/**
 * @file channels/analysis.ts
 * @description 分析引擎 IPC 通道和 API 定义
 */

import type { SecureInvoke, IpcSubscription } from '../types';

function toCloneablePayload<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

export const channels = {
    'analysis:funds-trace': true,
    'analysis:save-report': true,
    'analysis:load-report': true,
    'analysis:get-report-list': true,
    'analysis:get-paged-results': true,
    'analysis:delete-report': true,
    'analysis:export-pdf': true,
    'analysis:list-plugins': true,
    'analysis:v1-run-plugin': true,
    'analysis:v1-validate-package': true,
    'analysis:v1-install-package': true,
    'analysis:v1-list-packages': true,
    'analysis:v1-remove-package': true,
    'analysis:v1-get-dataset-page': true,
    'analysis:v1-export-dataset': true,
    'analysis:v1-cancel': true,
    'analysis:v1-cancel-active': true,
    'analysis:v1-cleanup': true,
    'analysis:export-plugin': true,
    'analysis:delete-plugin': true,
    'analysis-progress': true,
    'analysis:get-operators': true,
    'analysis:trace-source': true,
    'analysis:trace-target': true,
    'analysis:get-transactions-with-context': true,
    'analysis:get-pivot-filter-values': true,
    'analysis:get-daily-transactions': true,
    'analysis:get-node-timeline': true,
    'analysis:run-intelligence': true,
    'analysis:generate-investigative-report': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        analysis: {
            traceFunds: (params: any) => secureInvoke('analysis:funds-trace', params),
            saveReport: (caseId: any, subjectId: any, reportData: any) => secureInvoke('analysis:save-report', { caseId, subjectId, reportData }),
            loadReport: (caseId: any, reportId: any, subjectId?: any) => secureInvoke('analysis:load-report', { caseId, reportId, subjectId }),
            getReportList: (caseId: any, algorithmId: any, subjectId?: any) => secureInvoke('analysis:get-report-list', { caseId, algorithmId, subjectId }),
            getPagedResults: (caseId: any, reportId: any, page: any, pageSize: any, orderBy?: any, orderDir?: any, searchQuery?: any) => secureInvoke('analysis:get-paged-results', { caseId, reportId, page, pageSize, orderBy, orderDir, searchQuery }),
            deleteReport: (caseId: any, reportId: any) => secureInvoke('analysis:delete-report', { caseId, reportId }),
            exportPdf: (htmlContent: string, defaultFilename: string) => secureInvoke('analysis:export-pdf', { htmlContent, defaultFilename }),
            listPlugins: () => secureInvoke('analysis:list-plugins'),
            runV1Plugin: (pluginId: string, caseId: any, bankCards: string[], params: any, selection?: any) => secureInvoke(
                'analysis:v1-run-plugin',
                toCloneablePayload({ pluginId, caseId, bankCards, params, selection }),
            ),
            validateV1Package: (sourcePath: string) => secureInvoke('analysis:v1-validate-package', { sourcePath }),
            installV1Package: (sourcePath: string, expectedPackageHash: string) => secureInvoke('analysis:v1-install-package', { sourcePath, expectedPackageHash }),
            listV1Packages: () => secureInvoke('analysis:v1-list-packages'),
            removeV1Package: (pluginId: string) => secureInvoke('analysis:v1-remove-package', pluginId),
            getV1DatasetPage: (executionId: string, datasetId: string, cursor: string | null, limit: number) => secureInvoke('analysis:v1-get-dataset-page', { executionId, datasetId, cursor, limit }),
            exportV1Dataset: (executionId: string, datasetId: string, fileName?: string) => secureInvoke('analysis:v1-export-dataset', { executionId, datasetId, fileName }),
            cancelV1: (executionId: string) => secureInvoke('analysis:v1-cancel', executionId),
            cancelActiveV1: () => secureInvoke('analysis:v1-cancel-active'),
            cleanupV1: (executionId: string) => secureInvoke('analysis:v1-cleanup', executionId),
            exportPlugin: (pluginId: any) => secureInvoke('analysis:export-plugin', pluginId),
            deletePlugin: (pluginId: any) => secureInvoke('analysis:delete-plugin', pluginId),
            onProgress: (callback: any) => {
                const subscription = (_event: any, data: any) => callback(data);
                ipc.on('analysis-progress', subscription);
                return () => ipc.removeListener('analysis-progress', subscription);
            },
            getOperators: () => secureInvoke('analysis:get-operators'),
            traceSource: (caseId: any, transaction: any, options: any) => secureInvoke('analysis:trace-source', { caseId, transaction, options }),
            traceTarget: (caseId: any, transaction: any, options: any) => secureInvoke('analysis:trace-target', { caseId, transaction, options }),
            getTransactionsWithContext: (caseId: any, transaction: any, options: any) => secureInvoke('analysis:get-transactions-with-context', { caseId, transaction, options }),
            getPivotFilterValues: (caseId: any, dataType: any, field: any) => secureInvoke('analysis:get-pivot-filter-values', { caseId, dataType, field }),
            getDailyTransactions: (params: any) => secureInvoke('analysis:get-daily-transactions', params),
            getNodeTimeline: (caseId: any, account: any) => secureInvoke('analysis:get-node-timeline', { caseId, account }),
            runIntelligence: (params: any) => secureInvoke('analysis:run-intelligence', params),
            generateInvestigativeReport: (params: any) => secureInvoke('analysis:generate-investigative-report', params),
        },
    };
}
