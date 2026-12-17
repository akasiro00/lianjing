import { ref } from 'vue'

export function useMoneyFlowTimeline() {
    const timelineData = ref<Array<{ date: string, amountIn: number, amountOut: number, countIn: number, countOut: number }> | null>(null)
    const timelineLoading = ref(false)
    const selectedAccount = ref<string>('')
    const selectedDisplayName = ref<string>('')

    const fetchTimeline = async (caseId: number, account: string, displayName?: string) => {
        if (!account) return

        selectedAccount.value = account
        selectedDisplayName.value = displayName || account
        timelineLoading.value = true
        timelineData.value = null

        try {
            // @ts-ignore
            const res = await window.electronAPI.analysis.getNodeTimeline(caseId, account)
            if (res && res.success) {
                timelineData.value = res.data || []
            }
        } catch (e) {
            console.error('Failed to fetch timeline', e)
        } finally {
            timelineLoading.value = false
        }
    }

    const clearTimeline = () => {
        timelineData.value = null
        selectedAccount.value = ''
        selectedDisplayName.value = ''
    }

    return {
        timelineData,
        timelineLoading,
        selectedAccount,
        selectedDisplayName,
        fetchTimeline,
        clearTimeline
    }
}
