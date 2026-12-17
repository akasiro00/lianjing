/**
 * @file analysis.ts
 * @description Analysis IPC registration entry.
 */

import { registerAnalysisMoneyHandlers } from './analysis/analysisMoneyHandlers';
import { registerAnalysisPluginHandlers } from './analysis/analysisPluginHandlers';
import { registerAnalysisReportHandlers } from './analysis/analysisReportHandlers';

export function registerAnalysisHandlers(): void {
    registerAnalysisReportHandlers();
    registerAnalysisPluginHandlers();
    registerAnalysisMoneyHandlers();
}
