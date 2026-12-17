/**
 * @file case.ts
 * @description 案件管理 Pinia Store，处理案件的增删改查和当前选中的案件状态
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { defineStore } from 'pinia'

export interface Case {
    id: number | string;
    case_name: string;
    case_number?: string;
    case_status?: string;
    case_start_time?: string;
    description?: string;
    password?: string;
    closed_status?: number;
    [key: string]: any;
}

export interface CaseFilter {
    caseNumber?: string;
    caseName?: string;
    startDate?: string;
    endDate?: string;
}

interface CaseState {
    cases: Case[];
    loading: boolean;
    filter: CaseFilter;
    currentCaseId: number | string | null;
}

export const useCaseStore = defineStore('case', {
    state: (): CaseState => ({
        cases: [],
        loading: false,
        filter: {
            caseNumber: '',
            caseName: '',
            startDate: '',
            endDate: ''
        },
        // 如果可用，从本地存储初始化
        currentCaseId: localStorage.getItem('activeCaseId') ? localStorage.getItem('activeCaseId') : null
    }),
    getters: {
        currentCase: (state) => state.cases.find(c => String(c.id) === String(state.currentCaseId)) || null
    },
    actions: {
        async fetchCases(filter: CaseFilter = {}) {
            this.loading = true
            try {
                if (window.electronAPI) {
                    const res = await window.electronAPI.case.getAll(filter)
                    this.cases = (res && res.success && res.data) ? res.data : []
                }
            } catch (error) {
                console.error('Failed to fetch cases:', error)
            } finally {
                this.loading = false
            }
        },
        setCurrentCaseId(id: number | string | null) {
            this.currentCaseId = id
            if (id) {
                localStorage.setItem('activeCaseId', String(id))
            } else {
                localStorage.removeItem('activeCaseId')
            }
        },
        async deleteCase(caseId: number | string) {
            if (window.electronAPI) {
                const res = await window.electronAPI.case.delete(caseId)
                if (res && !res.success) {
                    throw new Error(res.message || '删除失败')
                }
                await this.fetchCases()
                // 如果删除的是当前选中的案件，则清除选中状态
                if (this.currentCaseId === caseId) {
                    this.setCurrentCaseId(null)
                }
            }
        },
        async createCase(caseData: Partial<Case>) {
            this.loading = true
            try {
                if (window.electronAPI) {
                    const result = await window.electronAPI.case.create(caseData)
                    if (result && !result.success) {
                        throw new Error(result.message || '创建案件失败')
                    }
                    await this.fetchCases()
                    return result.data
                }
            } catch (error) {
                console.error('Failed to create case:', error)
                throw error
            } finally {
                this.loading = false
            }
        },
        async updateCase(caseData: Partial<Case>) {
            this.loading = true
            try {
                if (window.electronAPI) {
                    const result = await window.electronAPI.case.update(caseData)
                    if (result && !result.success) {
                        throw new Error(result.message || '更新案件失败')
                    }
                    await this.fetchCases()
                }
            } catch (error) {
                console.error('Failed to update case:', error)
                throw error
            } finally {
                this.loading = false
            }
        }
    }
})
