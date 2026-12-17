import { dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs/promises';
import { v4 as uuidv4 } from 'uuid';

import { getCaseDatabaseInfo } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';
import { analysisPluginV1ExecutionRegistry } from '../../services/analysis-plugin-v1/analysisPluginV1ExecutionRegistry';
import {
    configureAnalysisPluginV1SystemIds,
    getAnalysisPluginV1PackageService,
} from '../../services/analysis-plugin-v1/analysisPluginV1PackageRegistry';
import { runSystemAnalysisPluginV1 } from '../../services/analysis-plugin-v1/systemAnalysisPluginV1Runner';
import { systemAnalysisPluginV1Registry } from '../../services/analysis-plugin-v1/systemAnalysisPluginV1Registry';
import { runAnalysisPluginV1Package } from '../../services/analysis-plugin-v1/analysisPluginV1PackageRunner';
import type { AnalysisPluginV1PackageRunResult } from '../../services/analysis-plugin-v1/analysisPluginV1PackageRunner';

export function toCloneableWireValue<T>(value: T): T {
    return JSON.parse(JSON.stringify(value, (_key, nestedValue) => (
        typeof nestedValue === 'bigint' ? Number(nestedValue) : nestedValue
    ))) as T;
}
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';

const SUBJECT_TYPES = new Set(['person', 'company', 'bankCard', 'other']);

function normalizeSelection(payload: any): {
    subjects: Array<{
        id: string | number;
        type: 'person' | 'company' | 'bankCard' | 'other';
        name?: string;
        bankCards?: string[];
    }>;
    bankCards: string[];
} {
    const bankCards: string[] = Array.isArray(payload?.bankCards)
        ? Array.from(new Set<string>(payload.bankCards
            .map((value: unknown) => String(value || '').trim())
            .filter((value: string) => Boolean(value))))
        : [];
    if (bankCards.length > 500) throw new Error('No more than 500 bank cards/accounts can be selected');
    const selectedCardSet = new Set(bankCards);
    const rawSubjects = Array.isArray(payload?.selection?.subjects) ? payload.selection.subjects : [];
    if (rawSubjects.length > 200) throw new Error('No more than 200 analysis subjects can be selected');
    const subjects = rawSubjects.map((subject: any) => {
        if (!subject || !['string', 'number'].includes(typeof subject.id)) throw new Error('Selected subject id is invalid');
        if (!SUBJECT_TYPES.has(subject.type)) throw new Error(`Selected subject type is invalid: ${subject.type || 'unknown'}`);
        const subjectBankCards = Array.isArray(subject.bankCards)
            ? Array.from(new Set<string>(subject.bankCards
                .map((value: unknown) => String(value || '').trim())
                .filter((value: string) => Boolean(value) && selectedCardSet.has(value))))
            : [];
        return {
            id: subject.id,
            type: subject.type,
            ...(typeof subject.name === 'string' && subject.name ? { name: subject.name.slice(0, 200) } : {}),
            ...(subjectBankCards.length > 0 ? { bankCards: subjectBankCards } : {}),
        };
    });
    return { subjects, bankCards };
}

function csvCell(value: unknown): string {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function safeExportName(value: unknown): string {
    const name = String(value || 'analysis-result').trim().slice(0, 100);
    return (name || 'analysis-result').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_');
}

export function registerAnalysisPluginV1Handlers(): void {
    configureAnalysisPluginV1SystemIds(() => systemAnalysisPluginV1Registry.ids());

    ipcMain.handle('analysis:v1-validate-package', handleIpc(async (_event, payload) => {
        const sourcePath = assertAuthorizedPath(payload?.sourcePath, 'read');
        return getAnalysisPluginV1PackageService().validatePackageFile(sourcePath);
    }));
    ipcMain.handle('analysis:v1-install-package', handleIpc(async (_event, payload) => {
        const sourcePath = assertAuthorizedPath(payload?.sourcePath, 'read');
        return getAnalysisPluginV1PackageService().installPackageFile({
            sourcePath,
            expectedPackageHash: payload?.expectedPackageHash,
        });
    }));
    ipcMain.handle('analysis:v1-list-packages', handleIpc(async () => (
        getAnalysisPluginV1PackageService().listInstalled()
    )));
    ipcMain.handle('analysis:v1-remove-package', handleIpc(async (_event, pluginId: string) => ({
        removed: getAnalysisPluginV1PackageService().removeInstalled(pluginId),
    })));

    ipcMain.handle('analysis:v1-run-plugin', handleIpc(async (event: IpcMainInvokeEvent, payload) => {
        const selection = normalizeSelection(payload);

        const executionId = uuidv4();
        const controller = new AbortController();
        analysisPluginV1ExecutionRegistry.begin(executionId, controller, payload?.caseId);
        try {
            const { knex: caseKnex } = await getCaseDatabaseInfo(payload.caseId);
            const onProgress = (progress: { percent: number; message?: string }) => (
                event.sender.send('analysis-progress', { pluginId: payload.pluginId, executionId, ...progress })
            );
            let result: AnalysisPluginV1PackageRunResult;
            if (systemAnalysisPluginV1Registry.getPackage(payload?.pluginId)) {
                result = await runSystemAnalysisPluginV1({
                    caseKnex,
                    executionId,
                    pluginId: payload.pluginId,
                    selection,
                    params: payload.params,
                    signal: controller.signal,
                    onProgress,
                });
            } else {
                const installed = getAnalysisPluginV1PackageService().getInstalled(payload?.pluginId);
                if (!installed) throw new Error(`Installed v1 algorithm not found: ${payload?.pluginId || 'unknown'}`);
                result = await runAnalysisPluginV1Package({
                    caseKnex,
                    executionId,
                    packageDefinition: installed.packageDefinition,
                    resultArtifact: installed.resultArtifact,
                    selection,
                    params: payload.params,
                    signal: controller.signal,
                    onProgress,
                });
            }
            analysisPluginV1ExecutionRegistry.complete(executionId, result);
            return toCloneableWireValue({
                success: true,
                data: {
                    executionId,
                    result: result.result,
                    usage: result.usage,
                    resultArtifact: result.resultArtifact,
                },
            });
        } catch (error) {
            analysisPluginV1ExecutionRegistry.fail(executionId);
            throw error;
        }
    }));

    ipcMain.handle('analysis:v1-get-dataset-page', handleIpc(async (_event, payload) => (
        toCloneableWireValue(await analysisPluginV1ExecutionRegistry.getDatasetPage(
            payload.executionId,
            payload.datasetId,
            payload.cursor ?? null,
            payload.limit,
        ))
    )));
    ipcMain.handle('analysis:v1-export-dataset', handleIpc(async (_event, payload) => {
        const result: any = await dialog.showSaveDialog({
            title: '导出算法结果',
            defaultPath: `${safeExportName(payload.fileName)}.csv`,
            filters: [{ name: 'CSV 文件', extensions: ['csv'] }],
        });
        if (result.canceled || !result.filePath) return { canceled: true };
        const file = await fs.open(result.filePath, 'w');
        let cursor: string | null = null;
        let rowCount = 0;
        let wroteHeader = false;
        try {
            do {
                const page = await analysisPluginV1ExecutionRegistry.getDatasetPage(
                    payload.executionId,
                    payload.datasetId,
                    cursor,
                    1_000,
                );
                const keys = page.definition.columns.map(column => column.key);
                const lines: string[] = [];
                if (!wroteHeader) {
                    lines.push(page.definition.columns.map(column => csvCell(column.label)).join(','));
                    wroteHeader = true;
                }
                lines.push(...page.rows.map(row => keys.map(key => csvCell(row[key])).join(',')));
                await file.write(`${rowCount === 0 ? '\uFEFF' : ''}${lines.join('\r\n')}\r\n`, undefined, 'utf8');
                rowCount += page.rows.length;
                cursor = page.nextCursor;
            } while (cursor);
        } finally {
            await file.close();
        }
        return { canceled: false, path: result.filePath, rowCount };
    }));
    ipcMain.handle('analysis:v1-cancel', handleIpc(async (_event, executionId: string) => ({ success: analysisPluginV1ExecutionRegistry.cancel(executionId) })));
    ipcMain.handle('analysis:v1-cancel-active', handleIpc(async () => ({ success: analysisPluginV1ExecutionRegistry.cancelActive() })));
    ipcMain.handle('analysis:v1-cleanup', handleIpc(async (_event, executionId: string) => ({ success: await analysisPluginV1ExecutionRegistry.cleanup(executionId) })));
}
