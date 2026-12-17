/**
 * @file money.ts
 * @description 资金流向分析 IPC 处理器，处理资金流向分析、循环检测等请求。
 */

import { ipcMain } from 'electron';
import { container } from '../di/container';
import { TYPES } from '../di/types';
import { IMoneyFlowService } from '../services/interfaces/IMoneyFlowService';

import { handleIpc } from '../utils/ipcHelper';

export function registerMoneyHandlers(): void {
    const moneyService = container.get<IMoneyFlowService>(TYPES.MoneyFlowService);

    ipcMain.handle('money:analyze', handleIpc(async (event, { caseId, rootTarget, direction, maxDepth, filters }) => {
        return await moneyService.analyzeFlow(caseId, rootTarget, direction, maxDepth, filters);
    }));

    ipcMain.handle('money:cycles', handleIpc(async (event, { caseId, target, threshold, maxDepth }) => {
        // data 仍是 string[][]，截断标志放在响应顶层，前端旧逻辑不受影响
        const { cycles, truncated } = await moneyService.detectCyclesWithStatus(caseId, target, threshold, maxDepth);
        return { success: true, data: cycles, truncated };
    }));

    ipcMain.handle('money:flow-details', handleIpc(async (event, { caseId, source, target, filters }) => {
        return await moneyService.getFlowDetails(caseId, source, target, filters);
    }));

    ipcMain.handle('money:analyze-interest-chain', handleIpc(async (event, { caseId, rootTarget, direction, maxDepth }) => {
        return await (moneyService as any).analyzeInterestChain(caseId, rootTarget, direction, maxDepth);
    }));
}
