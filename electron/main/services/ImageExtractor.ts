/**
 * @file ImageExtractor.ts
 * @description 图像提取器，用于从 Excel 文件中提取嵌入的图像并保存到本地资源目录
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import crypto from 'crypto';
import * as logger from '../utils/logger';

import { injectable } from 'inversify';

@injectable()
export class ImageExtractor {
    /**
     * 从第一个工作表中提取所有图像
     * 返回 <行号 (1-based), 绝对路径> 的 Map
     */
    static async extractImages(fileBuffer: Buffer, caseId: string | number, dbPath: string): Promise<Map<number, string>> {
        const imageMap = new Map<number, string>();

        try {
            const workbook = new ExcelJS.Workbook();
            // @ts-ignore: Buffer 类型兼容性
            await workbook.xlsx.load(fileBuffer);

            const worksheet = workbook.worksheets[0];
            if (!worksheet) return imageMap;

            // 从工作表中获取图像
            const images = worksheet.getImages();
            if (!images || images.length === 0) return imageMap;

            const caseDir = path.dirname(path.dirname(dbPath));
            const imagesDir = path.join(caseDir, 'resources', 'images');
            if (!fs.existsSync(imagesDir)) {
                fs.mkdirSync(imagesDir, { recursive: true });
            }

            for (const image of images) {
                const imageId = image.imageId;
                const range = image.range;

                // 确定行号 (1-based)
                // ExcelJS range.tl.nativeRow 是 0-based。
                let rowNumber = -1;

                // range 的类型安全检查
                if (typeof range === 'object' && range.tl) {
                    // @ts-ignore
                    rowNumber = range.tl.nativeRow + 1;
                }

                if (rowNumber === -1) continue;

                const media = workbook.model.media.find((m: any) => m.index === Number(imageId));
                if (!media || !media.buffer) continue;

                const extension = media.extension;
                const mediaBuffer = Buffer.from(media.buffer); // 将 ArrayBuffer 转换为 Buffer

                const hash = crypto.createHash('md5').update(mediaBuffer).digest('hex');
                const fileName = `${hash}.${extension}`;
                const savePath = path.join(imagesDir, fileName);
                const relativePath = path.join('resources', 'images', fileName); // 用于数据库存储的相对路径

                if (!fs.existsSync(savePath)) {
                    fs.writeFileSync(savePath, mediaBuffer);
                    logger.info(`[ImageExtractor] Saved extracted image: ${savePath}`);
                }

                // 每行只映射一张图像 (遇到的第一张)
                if (!imageMap.has(rowNumber)) {
                    imageMap.set(rowNumber, relativePath);
                }
            }

            return imageMap;

        } catch (error: any) {
            logger.error('[ImageExtractor] Failed to extract images', error);
            return imageMap;
        }

    }
}

export default ImageExtractor;
