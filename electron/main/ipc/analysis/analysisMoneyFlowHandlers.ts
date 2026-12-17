import { ipcMain } from 'electron';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { IMoneyFlowService } from '../../services/interfaces/IMoneyFlowService';
import { handleIpc } from '../../utils/ipcHelper';

function getMoneyFlowService(): IMoneyFlowService {
    return container.get<IMoneyFlowService>(TYPES.MoneyFlowService);
}

export function registerAnalysisMoneyFlowHandlers(): void {
    ipcMain.handle('analysis:funds-trace', handleIpc(async (event, params = {}) => {
        const {
            caseId,
            rootTarget,
            target,
            account,
            direction = 'both',
            maxDepth = 3,
            filters
        } = params as any;
        const traceTarget = rootTarget || target || account;

        if (!caseId || !traceTarget) {
            throw new Error('analysis:funds-trace requires caseId and rootTarget');
        }

        const data = await getMoneyFlowService().analyzeFlow(caseId, traceTarget, direction, maxDepth, filters);
        return { success: true, data };
    }));

    ipcMain.handle('analysis:trace-source', handleIpc(async (event, { caseId, transaction, options }) => {
        const data = await getMoneyFlowService().traceSource(caseId, transaction, options);
        return { success: true, data };
    }));

    ipcMain.handle('analysis:trace-target', handleIpc(async (event, { caseId, transaction, options }) => {
        const data = await getMoneyFlowService().traceTarget(caseId, transaction, options);
        return { success: true, data };
    }));

    ipcMain.handle('analysis:get-transactions-with-context', handleIpc(async (event, { caseId, transaction, options }) => {
        const data = await getMoneyFlowService().getTransactionsWithContext(caseId, transaction, options);
        return { success: true, data };
    }));

    ipcMain.handle('analysis:get-node-timeline', handleIpc(async (event, { caseId, account }) => {
        return await getMoneyFlowService().getNodeTimeline(caseId, account);
    }));
}
