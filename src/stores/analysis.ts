import { defineStore } from 'pinia'

interface AnalysisState {
    currentSummaryId: string | null;
    currentReport: any | null;
    historyList: any[];
    analyzing: boolean;
}

export const useAnalysisStore = defineStore('analysis', {
    state: (): AnalysisState => ({
        currentSummaryId: null,
        currentReport: null,
        historyList: [],
        analyzing: false
    }),
    actions: {
        setAnalyzing(status: boolean) {
            this.analyzing = status
        },
        setCurrentReport(report: any) {
            this.currentReport = report
            this.currentSummaryId = report?.summaryId || (report?.id ? String(report.id) : null)
        },
        setHistoryList(list: any[]) {
            this.historyList = list
        },
        async fetchHistory(caseId: number, subjectId?: string) {
            if (!caseId) return
            try {
                const res = await window.electronAPI.analysis.getReportList(caseId, undefined, subjectId)
                if (res.success) {
                    this.setHistoryList(res.data || [])
                }
            } catch (e) {
                console.error('Failed to fetch analysis history', e)
            }
        },
        async loadReportBySummaryId(caseId: number, summaryId: string) {
            try {
                const res = await window.electronAPI.analysis.loadReport(caseId, summaryId)
                if (res.success) {
                    this.setCurrentReport(res.data)
                    return res.data
                }
                return null
            } catch (e) {
                console.error('Failed to load report by summary ID', e)
                return null
            }
        }
    }
})
