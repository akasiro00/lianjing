import { registerAnalysisReportDataHandlers } from './analysisReportDataHandlers';
import { registerAnalysisReportExportHandlers } from './analysisReportExportHandlers';

export function registerAnalysisReportHandlers(): void {
    registerAnalysisReportDataHandlers();
    registerAnalysisReportExportHandlers();
}
