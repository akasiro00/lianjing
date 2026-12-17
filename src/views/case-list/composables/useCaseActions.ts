import { ElMessage, ElMessageBox } from 'element-plus'
import type { Router } from 'vue-router'
import { useCaseStore, type Case } from '@/stores/case'

export type CaseCommand =
  | 'encrypt'
  | 'updatePass'
  | 'removePass'
  | 'edit'
  | 'export'
  | 'close'
  | 'unclose'
  | 'delete'

export type PasswordModalMode = 'set' | 'update' | 'remove'

interface UseCaseActionsOptions {
  router: Router
  caseStore: ReturnType<typeof useCaseStore>
  checkAccess: (caseItem: Case) => Promise<boolean>
  refresh: () => void
  selectCase: (caseItem: Case) => void
  openEditCaseModal: () => void
  openExportCaseModal: () => void
  openPasswordModal: (mode: PasswordModalMode) => void
}

const sensitiveCommands = new Set<CaseCommand>([
  'export',
  'close',
  'unclose',
  'updatePass',
  'removePass',
  'edit',
  'delete',
])

export function useCaseActions(options: UseCaseActionsOptions) {
  const {
    router,
    caseStore,
    checkAccess,
    refresh,
    selectCase,
    openEditCaseModal,
    openExportCaseModal,
    openPasswordModal,
  } = options

  const handleImport = async (caseItem: Case) => {
    if (caseItem.closed_status === 1) {
      ElMessage.warning('案件已结案，无法导入')
      return
    }

    if (!(await checkAccess(caseItem))) return

    void router.push({
      path: '/workbench',
      query: { caseId: String(caseItem.id), tab: 'import' },
    })
  }

  const handleAnalyze = async (caseItem: Case) => {
    if (!(await checkAccess(caseItem))) return

    void router.push({
      path: '/workbench',
      query: { caseId: String(caseItem.id), tab: 'analysis' },
    })
  }

  const updateClosedStatus = async (caseItem: Case, closedStatus: 0 | 1) => {
    if (!window.electronAPI) return

    await window.electronAPI.case.update({
      id: caseItem.id,
      closed_status: closedStatus,
    })
    refresh()
  }

  const closeCase = async (caseItem: Case) => {
    try {
      await ElMessageBox.confirm('确定要结案吗？', '提示', { type: 'warning' })
    } catch {
      return
    }

    try {
      await updateClosedStatus(caseItem, 1)
      ElMessage.success('已结案')
    } catch (error) {
      console.error('Failed to close case:', error)
      ElMessage.error('结案失败')
    }
  }

  const reopenCase = async (caseItem: Case) => {
    try {
      await updateClosedStatus(caseItem, 0)
      ElMessage.success('已取消结案')
    } catch (error) {
      console.error('Failed to reopen case:', error)
      ElMessage.error('取消结案失败')
    }
  }

  const deleteCase = async (caseId: number | string) => {
    try {
      await ElMessageBox.confirm('确定要删除该案件吗？此操作不可恢复。', '警告', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'error',
      })
    } catch {
      return
    }

    try {
      await caseStore.deleteCase(caseId)
      ElMessage.success('删除成功')
    } catch (error) {
      console.error('Failed to delete case:', error)
      ElMessage.error('删除失败')
    }
  }

  const handleCommand = async (command: string, caseItem: Case) => {
    const caseCommand = command as CaseCommand
    selectCase(caseItem)

    if (sensitiveCommands.has(caseCommand) && !(await checkAccess(caseItem))) {
      return
    }

    switch (caseCommand) {
      case 'encrypt':
        openPasswordModal('set')
        break
      case 'updatePass':
        openPasswordModal('update')
        break
      case 'removePass':
        openPasswordModal('remove')
        break
      case 'edit':
        openEditCaseModal()
        break
      case 'export':
        openExportCaseModal()
        break
      case 'close':
        await closeCase(caseItem)
        break
      case 'unclose':
        await reopenCase(caseItem)
        break
      case 'delete':
        await deleteCase(caseItem.id)
        break
    }
  }

  return {
    handleImport,
    handleAnalyze,
    handleCommand,
  }
}
