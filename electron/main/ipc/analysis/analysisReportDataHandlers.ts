import { ipcMain } from 'electron';
import AnalysisReportService from '../../services/AnalysisReportService';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAnalysisReportDataHandlers(): void {
    ipcMain.handle('analysis:save-report', handleIpc(async (event, { caseId, subjectId, reportData }) => {
        const effectiveSubjectId = subjectId ?? reportData?.subjectId ?? null;
        const result = await AnalysisReportService.saveReport(caseId, effectiveSubjectId, reportData);
        return result;
    }));

    ipcMain.handle('analysis:get-report-list', handleIpc(async (event, { caseId, algorithmId, subjectId }) => {
        const reports = await AnalysisReportService.getReportList(caseId, algorithmId, subjectId);
        return { success: true, data: reports };
    }));

    ipcMain.handle('analysis:get-report', handleIpc(async (event, { caseId, reportId }) => {
        const report = await AnalysisReportService.loadReport(caseId, reportId);
        return { success: true, data: report };
    }));

    ipcMain.handle('analysis:load-report', handleIpc(async (event, { caseId, reportId, subjectId }) => {
        const report = await AnalysisReportService.loadReport(caseId, reportId, subjectId);
        return { success: true, data: report };
    }));

    ipcMain.handle('analysis:get-paged-results', handleIpc(async (event, { caseId, reportId, page, pageSize, orderBy, orderDir, searchQuery }) => {
        const result = await AnalysisReportService.getPagedResults(caseId, reportId, page, pageSize, orderBy, orderDir, searchQuery);
        return { success: true, ...result };
    }));

    ipcMain.handle('analysis:delete-report', handleIpc(async (event, { caseId, reportId }) => {
        await AnalysisReportService.deleteReport(caseId, reportId);
        return { success: true };
    }));
}
