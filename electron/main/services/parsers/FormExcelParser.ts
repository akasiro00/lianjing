import { getContainer, getTypes } from '../../di/lazyContainer';
/**
 * @file FormExcelParser.ts
 * @description 表单型 Excel 解析器，专门用于解析非表格形式的 Excel 文件（如简历、申请表）
 * @author xq
 * @date 2025-01-16 12:55:00
 */
import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import * as logger from '../../utils/logger';
import { DataConfigService } from '../DataConfigService';

interface FormParseResult {
    data: any[];
    images: { rowId: string, path: string }[];
}

export default class FormExcelParser {
    /**
     * 解析“表单样式”的 Excel 文件（非表格）。
     * 支持 .xlsx 文件（通过 ExcelJS 提取图片）。不支持 .xls 文件，将返回空结果并发出警告。
     */
    static async parse(filePath: string, caseId: number | string, dataType: string): Promise<FormParseResult> {
        logger.info(`[FormParser] Starting parse for ${filePath} (${dataType})`);

        const ext = path.extname(filePath).toLowerCase();
        if (ext !== '.xlsx') {
            logger.warn(`[FormParser] Unsupported file extension ${ext}. Only .xlsx is supported for image extraction.`);
            return { data: [], images: [] };
        }

        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(filePath);

        const worksheet = workbook.worksheets[0];
        if (!worksheet) {
            throw new Error('Excel file is empty');
        }

        // Load config for alias mapping
        const allConfig = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const config = allConfig[dataType];
        if (!config) {
            throw new Error(`Unknown data type: ${dataType}`);
        }
        const aliasMap = new Map<string, string>();
        for (const field of config.fields) {
            aliasMap.set(field.label, field.key);
            if (field.aliases) {
                for (const alias of field.aliases) {
                    aliasMap.set(alias, field.key);
                }
            }
        }

        const rowData: any = {};
        // Scan cells for key‑value pairs
        worksheet.eachRow((row) => {
            row.eachCell((cell, colNumber) => {
                const cellValue = cell.value ? String(cell.value).trim().replace(':', '').replace('：', '') : '';
                if (cellValue && aliasMap.has(cellValue)) {
                    const key = aliasMap.get(cellValue)!;
                    const rightCell = row.getCell(colNumber + 1);
                    const val = this.getCellValue(rightCell);
                    if (val) {
                        rowData[key] = val;
                    }
                }
            });
        });

        // Extract images (only .xlsx supports this)
        let photoPath = '';
        const images = (typeof worksheet.getImages === 'function') ? worksheet.getImages() : [];
        if (images && images.length > 0) {
            const assetsDir = path.join(path.dirname(filePath), 'assets', 'photos');
            if (!fs.existsSync(assetsDir)) {
                fs.mkdirSync(assetsDir, { recursive: true });
            }
            for (const image of images) {
                const imgId = image.imageId;
                // @ts-ignore – internal ExcelJS model
                const media = (workbook.model as any).media?.find((m: any) => m.index === Number(imgId));
                if (media) {
                    const buffer = media.buffer;
                    const extension = media.extension || 'png';
                    const filename = `photo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${extension}`;
                    const itemsPath = path.join(assetsDir, filename);
                    fs.writeFileSync(itemsPath, buffer);
                    logger.info(`[FormParser] Extracted image to ${itemsPath}`);
                    photoPath = itemsPath;
                    break; // only first photo
                }
            }
        }

        if (photoPath) {
            rowData['photo_path'] = photoPath;
        }

        if (Object.keys(rowData).length === 0) {
            return { data: [], images: [] };
        }

        return {
            data: [rowData],
            images: [] // images handled internally
        };
    }

    private static getCellValue(cell: ExcelJS.Cell): string {
        if (!cell || cell.value === null || cell.value === undefined) return '';
        if (typeof cell.value === 'object' && 'richText' in cell.value) {
            return (cell.value as any).richText.map((t: any) => t.text).join('');
        }
        if (cell.value instanceof Date) {
            const date = cell.value;
            const pad = (n: number) => n.toString().padStart(2, '0');
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
        }
        return String(cell.value).trim();
    }
}
