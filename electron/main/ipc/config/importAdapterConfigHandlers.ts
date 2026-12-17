import fs from 'node:fs';
import path from 'node:path';
import { app, ipcMain, shell } from 'electron';
import {
    DeriveImportAdapterRequestSchema,
    ImportAdapterValidationRequestSchema,
    ImportAdapterAiPromptRequestSchema,
    RemoveImportAdapterRequestSchema,
} from '../../../common/schemas';
import type {
    DeriveImportAdapterRequest,
    ImportAdapterValidationRequest,
} from '../../../common/types';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { getCaseDatabaseInfo } from '../../database/knex';
import { ImportAdapterPackageService } from '../../services/ImportAdapterPackageService';
import { DataConfigService } from '../../services/DataConfigService';
import ImportTemplateService from '../../services/ImportTemplateService';
import {
    migrateLegacyImportAdapters,
    resolveImportAdapterDirectories,
} from '../../services/import-adapters/importAdapterPaths';
import { setActiveImportAdapterPackageService } from '../../services/import-adapters/importAdapterRuntime';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';
import { validateIpc } from '../../utils/validationMiddleware';
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';

let importAdapterPackageService: ImportAdapterPackageService | null = null;

function getService(): ImportAdapterPackageService {
    if (!importAdapterPackageService) {
        throw new Error('适配包服务尚未初始化');
    }
    return importAdapterPackageService;
}

function authorizeValidationPaths(request: ImportAdapterValidationRequest): ImportAdapterValidationRequest {
    return {
        ...request,
        packagePath: assertAuthorizedPath(request.packagePath, 'read'),
        sampleFilePath: assertAuthorizedPath(request.sampleFilePath, 'read'),
    };
}

export function registerImportAdapterConfigHandlers(storageRoot: string): void {
    const directories = resolveImportAdapterDirectories({
        isPackaged: app.isPackaged,
        projectRoot: process.cwd(),
        resourcesPath: process.resourcesPath,
        storageRoot,
        userDataPath: app.getPath('userData'),
        portableExecutableDir: process.env.PORTABLE_EXECUTABLE_DIR,
    });
    if (migrateLegacyImportAdapters(directories)) {
        logger.info(`[ImportAdapter] 已将开发适配器迁移到用户目录: ${directories.userDirectory}`);
    }
    importAdapterPackageService = new ImportAdapterPackageService(
        path.dirname(directories.userDirectory),
        container.get<ImportTemplateService>(TYPES.ImportTemplateService),
        container.get<DataConfigService>(TYPES.DataConfigService),
        app.getVersion(),
    );
    setActiveImportAdapterPackageService(importAdapterPackageService);

    ipcMain.handle('config:list-import-adapters', handleIpc(async () => (
        getService().listPackages()
    )));

    ipcMain.handle('config:build-import-adapter-ai-prompt', handleIpc(validateIpc(
        ImportAdapterAiPromptRequestSchema,
        async (_event, request: { sampleFilePath: string }) => {
            const sampleFilePath = assertAuthorizedPath(request.sampleFilePath, 'read');
            return getService().buildAiPrompt(sampleFilePath);
        },
    )));

    ipcMain.handle('config:validate-import-adapter', handleIpc(validateIpc(
        ImportAdapterValidationRequestSchema,
        async (_event, request: ImportAdapterValidationRequest) => {
            const authorized = authorizeValidationPaths(request);
            const { knex } = await getCaseDatabaseInfo(authorized.caseId);
            return getService().validatePackage(
                authorized.packagePath,
                authorized.sampleFilePath,
                knex,
                authorized.caseId,
            );
        },
    )));

    ipcMain.handle('config:install-import-adapter', handleIpc(validateIpc(
        ImportAdapterValidationRequestSchema,
        async (event, request: ImportAdapterValidationRequest) => {
            const authorized = authorizeValidationPaths(request);
            const { knex } = await getCaseDatabaseInfo(authorized.caseId);
            const result = await getService().installPackage(
                authorized.packagePath,
                authorized.sampleFilePath,
                knex,
                authorized.caseId,
            );
            event.sender.send('config:changed', { type: 'import-adapter' });
            return result;
        },
    )));

    ipcMain.handle('config:derive-import-adapter', handleIpc(validateIpc(
        DeriveImportAdapterRequestSchema,
        async (event, request: DeriveImportAdapterRequest) => {
            const authorized: DeriveImportAdapterRequest = {
                ...request,
                sampleFilePath: assertAuthorizedPath(request.sampleFilePath, 'read'),
            };
            const { knex } = await getCaseDatabaseInfo(authorized.caseId);
            const result = await getService().deriveAndInstallPackage(authorized, knex);
            event.sender.send('config:changed', { type: 'import-adapter' });
            return result;
        },
    )));

    ipcMain.handle('config:remove-import-adapter', handleIpc(validateIpc(
        RemoveImportAdapterRequestSchema,
        async (event, request: { adapterId: string }) => {
            const removed = await getService().removePackage(request.adapterId);
            if (removed) event.sender.send('config:changed', { type: 'import-adapter' });
            return removed;
        },
    )));

    ipcMain.handle('config:open-import-adapter-directory', handleIpc(async (
        _event,
        request: { kind?: string },
    ) => {
        if (request?.kind !== 'user' && request?.kind !== 'reference') {
            throw new Error('不支持的适配器目录类型');
        }
        const targetDirectory = request.kind === 'user'
            ? directories.userDirectory
            : directories.referenceDirectory;
        if (request.kind === 'user') fs.mkdirSync(targetDirectory, { recursive: true });
        if (!fs.existsSync(targetDirectory) || !fs.statSync(targetDirectory).isDirectory()) {
            throw new Error('适配器目录不存在');
        }
        const openError = await shell.openPath(targetDirectory);
        if (openError) throw new Error(openError);
        return true;
    }));
}
