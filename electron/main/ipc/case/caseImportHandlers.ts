import { ipcMain, app } from 'electron';
import path from 'path';
import fs from 'fs/promises';
// @ts-ignore
import AdmZip from 'adm-zip';
import { fileExists, verifyFileIntegrity } from '../../utils/caseFileUtils';
import { getMainKnex } from '../../database/knex';
import * as logger from '../../utils/logger';
import { handleIpc } from '../../utils/ipcHelper';
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';
import { ensureCasesDirectory, generateDailyCaseNumber } from './caseStorageUtils';
import { assertManifestCoversDatabase, assertSafeZipEntries, assertTrustedCaseDatabase, stripUntrustedSchemaObjects } from './casePackageValidation';

async function resolvePackageRoot(extractPath: string): Promise<string> {
    let finalExtractPath = extractPath;
    if (!(await fileExists(path.join(finalExtractPath, 'metadata.json')))) {
        const files = await fs.readdir(finalExtractPath);
        const visibleFiles = files.filter(f => !f.startsWith('.') && f !== '__MACOSX');

        if (visibleFiles.length === 1) {
            const subDir = path.join(finalExtractPath, visibleFiles[0]);
            const stat = await fs.stat(subDir);
            if (stat.isDirectory()) {
                logger.info(`[IPC:import-case] Detected nested directory, adjusting root to: ${visibleFiles[0]}`);
                finalExtractPath = subDir;
            }
        }
    }

    return finalExtractPath;
}

async function verifyPackageIntegrity(packageRoot: string, ignoreIntegrity?: boolean): Promise<void> {
    const manifestPath = path.join(packageRoot, 'manifest.json');
    if (!(await fileExists(manifestPath))) {
        assertManifestCoversDatabase(undefined);
    }

    const manifestContent = await fs.readFile(manifestPath, 'utf8');
    const manifest = JSON.parse(manifestContent);
    assertManifestCoversDatabase(manifest);
    const isValid = await verifyFileIntegrity(packageRoot, manifest);
    if (!isValid && !ignoreIntegrity) {
        throw new Error('案件包文件完整性验证失败');
    }
    if (!isValid) {
        logger.warn('[IPC:import-case] Integrity check failed but ignored by user choice');
    }
}

async function readCaseMetadata(packageRoot: string): Promise<any> {
    const metadataPath = path.join(packageRoot, 'metadata.json');
    if (!(await fileExists(metadataPath))) {
        const files = await fs.readdir(packageRoot);
        logger.error(`[IPC:import-case] metadata.json not found in ${packageRoot}. Contents: ${files.join(', ')}`);
        throw new Error('无效的案件包：找不到 metadata.json');
    }

    const metadataContent = await fs.readFile(metadataPath, 'utf8');
    return JSON.parse(metadataContent);
}

export function registerCaseImportHandlers(projectRoot: string): void {
    ipcMain.handle('import-case', handleIpc(async (event, importFilePath, importOptions = {}) => {
        // 案件包路径必须来自文件选择对话框（select-import-file）
        const packagePath = assertAuthorizedPath(importFilePath, 'read');
        const knex = getMainKnex();
        const userDataPath = app.getPath('userData');
        // 每次导入用独立的临时目录：共用目录时，上一次失败残留的文件会混进这次导入
        const tempDir = await fs.mkdtemp(path.join(userDataPath, 'temp_import_'));

        try {
            const casesDir = await ensureCasesDirectory(knex, 'IPC:import-case');

            logger.info(`[IPC:import-case] Starting import for file: ${packagePath}`);
            const fileStat = await fs.stat(packagePath);
            logger.info(`[IPC:import-case] File size: ${fileStat.size} bytes`);

            const zip = new AdmZip(packagePath);
            assertSafeZipEntries(zip.getEntries());

            const extractPath = path.join(tempDir, 'extracted');
            await fs.mkdir(extractPath, { recursive: true });
            zip.extractAllTo(extractPath, true);

            const finalExtractPath = await resolvePackageRoot(extractPath);
            await verifyPackageIntegrity(finalExtractPath, importOptions.ignoreIntegrity);
            const metadata = await readCaseMetadata(finalExtractPath);
            const sourceDbPath = path.join(finalExtractPath, 'case.db');
            if (!(await fileExists(sourceDbPath))) throw new Error('无效的案件包：找不到 case.db');
            // 先验库再建案件记录，校验失败不留下空案件
            await assertTrustedCaseDatabase(sourceDbPath);

            const existingCase = await knex('cases')
                .where('case_number', metadata.case_number)
                .orWhere(function () {
                    this.where('description', metadata.description)
                        .where('case_name', metadata.case_name);
                })
                .first();

            if (existingCase) {
                throw new Error(`Case "${metadata.case_name}" already exists, cannot import duplicate`);
            }

            const newCaseNumber = await generateDailyCaseNumber(knex);

            const [newCaseId] = await knex('cases').insert({
                case_name: metadata.case_name,
                case_status: '初核',
                case_number: newCaseNumber,
                created_time: metadata.created_time,
                case_start_time: metadata.created_time,
                password: metadata.encrypted ? 'encrypted' : undefined,
                description: metadata.description,
                db_path: ''
            });

            try {
                const targetDbPath = path.join(casesDir, `${newCaseNumber}_id${newCaseId}.db`);
                await fs.copyFile(sourceDbPath, targetDbPath);
                const stripped = await stripUntrustedSchemaObjects(targetDbPath);
                if (stripped.length) {
                    logger.info(`[IPC:import-case] Removed ${stripped.length} trigger/view object(s) from imported database; FTS triggers are rebuilt on next data import`);
                }

                await knex('cases')
                    .where('id', newCaseId)
                    .update({ db_path: targetDbPath });

                const sourceAttachmentsDir = path.join(finalExtractPath, 'attachments');
                if (await fileExists(sourceAttachmentsDir)) {
                    const targetAttachmentsDir = path.join(projectRoot, 'attachments', `case_${newCaseId}`);
                    await fs.mkdir(targetAttachmentsDir, { recursive: true });
                    await fs.cp(sourceAttachmentsDir, targetAttachmentsDir, { recursive: true });
                }
            } catch (copyError) {
                // 复制失败时撤回案件记录，避免列表里出现打不开的空案件
                await knex('cases').where('id', newCaseId).delete();
                throw copyError;
            }

            logger.info(`[IPC:import-case] Case imported successfully`, { caseId: newCaseId, caseName: metadata.case_name });

            return { success: true, caseId: newCaseId, caseName: metadata.case_name, caseNumber: newCaseNumber };
        } finally {
            await fs.rm(tempDir, { recursive: true, force: true });
        }
    }));
}
