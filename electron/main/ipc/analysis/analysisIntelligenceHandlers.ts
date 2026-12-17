import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import AnalysisReportService from '../../services/AnalysisReportService';
import { IntelligenceAnalyzer } from '../../services/analysis/IntelligenceAnalyzer';
import { InvestigativeReportEngine } from '../../services/InvestigativeReportEngine';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';

export function registerAnalysisIntelligenceHandlers(): void {
    ipcMain.handle('analysis:run-intelligence', handleIpc(async (event, { caseId, method }) => {
        logger.info(`[IPC:analysis:run-intelligence] Method: ${method}, Case: ${caseId}`);
        const analyzer = container.get<IntelligenceAnalyzer>(TYPES.IntelligenceAnalyzer);
        const { knex } = await getCaseDatabaseInfo(caseId);

        let results: any[] = [];
        if (method === 'money-person-divergence') {
            results = await analyzer.detectMoneyPersonDivergence(knex, caseId);
        } else if (method === 'communication-triggered') {
            results = await analyzer.detectCommunicationTriggeredFlows(knex, caseId);
        }

        const reportData = {
            pluginId: `intelligence-${method}`,
            pluginName: `智能研判-${method === 'money-person-divergence' ? '钱人背离' : '通讯协同'}`,
            subjectId: null,
            subjectName: '全量数据碰撞',
            params: { method },
        };

        const saveRes = await AnalysisReportService.saveReport(caseId, null, reportData);
        return { success: true, reportId: saveRes.reportId, data: results };
    }));

    ipcMain.handle('analysis:generate-investigative-report', handleIpc(async (event, { caseId, rootAccount }) => {
        logger.info(`[IPC:analysis:generate-investigative-report] Case: ${caseId}, Root: ${rootAccount}`);
        const engine = container.get<InvestigativeReportEngine>(TYPES.InvestigativeReportEngine);
        const { knex } = await getCaseDatabaseInfo(caseId);

        const reportContent = await engine.generateFullReport(knex, caseId, rootAccount);
        return { success: true, data: reportContent };
    }));
}
