import { registerAnalysisIntelligenceHandlers } from './analysisIntelligenceHandlers';
import { registerAnalysisMoneyFlowHandlers } from './analysisMoneyFlowHandlers';
import { registerAnalysisTransactionQueryHandlers } from './analysisTransactionQueryHandlers';

export function registerAnalysisMoneyHandlers(): void {
    registerAnalysisMoneyFlowHandlers();
    registerAnalysisTransactionQueryHandlers();
    registerAnalysisIntelligenceHandlers();
}
