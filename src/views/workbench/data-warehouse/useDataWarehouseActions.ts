import { ElMessage, ElMessageBox } from 'element-plus'
import type { ComputedRef, Ref } from 'vue'
import { dataTypes } from '@/utils/fields'

interface UseDataWarehouseActionsOptions {
  caseId: ComputedRef<string | undefined>
  currentDataType: Ref<string>
  selectedRows: Ref<any[]>
  loading: Ref<boolean>
  reloadData: () => Promise<void>
}

export function useDataWarehouseActions({
  caseId,
  currentDataType,
  selectedRows,
  loading,
  reloadData,
}: UseDataWarehouseActionsOptions) {
  const handleDeleteData = async () => {
    if (selectedRows.value.length === 0) {
      ElMessage.warning('请先选择要删除的数据')
      return
    }

    try {
      await ElMessageBox.confirm(
        `确定要删除选中的 ${selectedRows.value.length} 条数据吗？此操作不可恢复。`,
        '警告',
        { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' },
      )

      const api = getDataApi()
      loading.value = true
      const response = await api.delete({
        caseId: getRequiredCaseId(caseId),
        dataType: currentDataType.value,
        ids: selectedRows.value.map(row => row.id),
      })

      if (response.success) {
        ElMessage.success('删除成功')
        await reloadData()
        return
      }

      ElMessage.error(`删除失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      handleActionError(error)
    } finally {
      loading.value = false
    }
  }

  const handleClearData = async () => {
    try {
      await ElMessageBox.confirm(
        `确定要清空所有【${dataTypes[currentDataType.value] || currentDataType.value}】数据吗？此操作不可恢复！`,
        '严重警告',
        { confirmButtonText: '确定清空', cancelButtonText: '取消', type: 'error' },
      )

      const api = getDataApi()
      loading.value = true
      const response = await api.clear({
        caseId: getRequiredCaseId(caseId),
        dataType: currentDataType.value,
      })

      if (response.success) {
        ElMessage.success('清空成功')
        await reloadData()
        return
      }

      ElMessage.error(`清空失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      handleActionError(error)
    } finally {
      loading.value = false
    }
  }

  const handleClearAllData = async () => {
    try {
      await ElMessageBox.confirm(
        '此操作将永久删除该案件下【所有类型】的数据（包括所有流水、话单、档案等）。\n\n数据一旦清空无法恢复，请确认！',
        '危险操作确认',
        {
          confirmButtonText: '确定全部清空',
          cancelButtonText: '取消',
          type: 'error',
          confirmButtonClass: 'el-button--danger',
        },
      )

      await ElMessageBox.prompt('请输入 "DELETE" 以确认删除', '最终确认', {
        confirmButtonText: '执行删除',
        cancelButtonText: '取消',
        inputPattern: /^DELETE$/,
        inputErrorMessage: '输入不正确，请输入 "DELETE"',
      })

      const api = getDataApi()
      loading.value = true
      const response = await api.clearAllTypes({
        caseId: getRequiredCaseId(caseId),
      })

      if (response.success) {
        ElMessage.success('案件数据已全部清空')
        await reloadData()
        return
      }

      ElMessage.error(`清空失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      handleActionError(error)
    } finally {
      loading.value = false
    }
  }

  return {
    handleDeleteData,
    handleClearData,
    handleClearAllData,
  }
}

function getRequiredCaseId(caseId: ComputedRef<string | undefined>) {
  if (!caseId.value) throw new Error('未指定案件ID')
  return caseId.value
}

function getDataApi() {
  const api = window.electronAPI?.data
  if (!api) throw new Error('数据服务不可用')
  return api
}

function handleActionError(error: any) {
  if (error === 'cancel' || error === 'close') return
  ElMessage.error(`操作出错: ${error?.message || String(error)}`)
}
