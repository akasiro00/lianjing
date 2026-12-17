import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { Case } from '@/stores/case'

export function useCaseAccess() {
  const unlockedCases = ref(new Set<string>())

  const checkAccess = async (caseItem: Case): Promise<boolean> => {
    if (!caseItem.password) return true

    const caseId = String(caseItem.id)
    if (unlockedCases.value.has(caseId)) return true

    try {
      const { value } = await ElMessageBox.prompt('该案件已加密，请输入密码', '安全验证', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        inputType: 'password',
        inputPattern: /\S/,
        inputErrorMessage: '密码不能为空',
      })

      if (value !== caseItem.password) {
        ElMessage.error('密码错误')
        return false
      }

      unlockedCases.value.add(caseId)
      ElMessage.success('验证通过')
      return true
    } catch {
      return false
    }
  }

  const clearCaseAccess = (caseId?: number | string | null) => {
    if (caseId == null) return
    unlockedCases.value.delete(String(caseId))
  }

  return {
    unlockedCases,
    checkAccess,
    clearCaseAccess,
  }
}
