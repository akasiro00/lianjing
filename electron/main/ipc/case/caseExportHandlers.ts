import { ipcMain, app } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';
import { createCasePackage, createFileManifest } from '../../utils/caseFileUtils';
import { getMainKnex } from '../../database/knex';
import * as logger from '../../utils/logger';
import { handleIpc } from '../../utils/ipcHelper';
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';

export function registerCaseExportHandlers(): void {
    ipcMain.handle('export-case', handleIpc(async (event, caseId, exportOptions = {}) => {
        const userDataPath = app.getPath('userData');
        // 导出目录必须来自目录选择对话框（select-export-path）；未指定时落到应用数据目录。
        // 在读取、复制案件库之前校验，拒绝时不留下临时副本
        const exportDir = exportOptions.exportPath
            ? assertAuthorizedPath(exportOptions.exportPath, 'write')
            : userDataPath;
        const knex = getMainKnex();
        const tempDir = path.join(userDataPath, 'temp_exports');

        await fs.mkdir(tempDir, { recursive: true });

        const caseInfo = await knex('cases')
            .select('*')
            .where('id', caseId)
            .first();

        if (!caseInfo) throw new Error('案件不存在');
        if (!caseInfo.db_path) throw new Error('案件数据库路径未设置');
        if (!fsSync.existsSync(caseInfo.db_path)) throw new Error('案件数据库文件不存在');

        const caseExportDir = path.join(tempDir, `case_${caseId}`);
        await fs.mkdir(caseExportDir, { recursive: true });

        const sourceDbPath = caseInfo.db_path;
        const targetDbPath = path.join(caseExportDir, 'case.db');
        await fs.copyFile(sourceDbPath, targetDbPath);

        const attachmentsDir = path.join(caseExportDir, 'attachments');
        await fs.mkdir(attachmentsDir, { recursive: true });

        const metadata = {
            version: '1.0',
            case_id: `case_${caseId}`,
            case_number: caseInfo.case_number,
            case_name: caseInfo.case_name,
            created_time: caseInfo.created_time,
            export_time: new Date().toISOString(),
            exporter: exportOptions.exporter || 'Unknown',
            description: caseInfo.description,
            encrypted: !!caseInfo.password,
            encryption_method: caseInfo.password ? 'AES-256' : null,
            schema_version: '1.0'
        };

        await fs.writeFile(path.join(caseExportDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

        const manifest = await createFileManifest(caseExportDir);
        await fs.writeFile(path.join(caseExportDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

        const finalFileName = `案件_${caseInfo.case_number}.case`;
        // 案件编号由用户输入，去掉路径分隔符等字符，防止文件名把写入位置带出导出目录
        const exportPath = path.join(exportDir, finalFileName.replace(/[\\/:*?"<>|]/g, '_'));
        await createCasePackage(caseExportDir, exportPath);

        await fs.rm(tempDir, { recursive: true, force: true });

        logger.info(`[IPC:export-case] Case exported successfully`, { exportPath });

        return { success: true, filePath: exportPath, fileName: finalFileName };
    }));
}
