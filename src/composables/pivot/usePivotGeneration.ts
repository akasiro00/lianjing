import type { Ref, ShallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import type { PivotConfig, PivotResult } from '@/types/pivot'
import { TaskProgressService } from '@/services/TaskProgressService'

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

interface UsePivotGenerationOptions {
  config: Ref<PivotConfig>
  currentCaseId: Ref<string>
  pivotResult: ShallowRef<PivotResult | null>
}

export function usePivotGeneration({
  config,
  currentCaseId,
  pivotResult
}: UsePivotGenerationOptions) {
  const waitForPivotResult = async (taskId: string): Promise<PivotResult> => {
    while (true) {
      const localTask = TaskProgressService.getTask(taskId)
      if (localTask?.status === 'cancelled') {
        throw new Error('任务已取消')
      }

      const statusRes = await window.electronAPI.pivot.taskStatus(taskId)
      if (!statusRes.success || !statusRes.data) {
        throw new Error(statusRes.message || '任务状态不可用')
      }

      if (statusRes.data.status === 'completed') {
        return statusRes.data.result as PivotResult
      }

      if (statusRes.data.status === 'failed') {
        throw new Error((statusRes.data as any).error || statusRes.message || '生成失败')
      }

      if (statusRes.data.status === 'cancelled') {
        throw new Error('任务已取消')
      }

      await sleep(800)
    }
  }

  const generatePivot = async () => {
    if (!currentCaseId.value) {
      ElMessage.warning('请先选择案件')
      return
    }

    if (config.value.rowFields.length === 0 && config.value.columnFields.length === 0) {
      ElMessage.warning('请至少选择一个行字段或列字段')
      return
    }

    if (config.value.valueFields.length === 0) {
      ElMessage.warning('请至少选择一个值字段')
      return
    }

    await TaskProgressService.runTask(
      '生成透视表',
      async () => {
        const rawConfig = JSON.parse(JSON.stringify(config.value))
        const taskId = TaskProgressService.getCurrentTaskId()
        if (!taskId) {
          throw new Error('任务 ID 创建失败')
        }

        const res = await window.electronAPI.pivot.generateAsync({
          ...rawConfig,
          caseId: currentCaseId.value,
          taskId
        })

        if (!res.success) {
          throw new Error(res.message || '生成失败')
        }

        // pivot:generate-async 只返回 { taskId }，结果一律轮询任务状态获取
        const result = await waitForPivotResult(taskId)
        pivotResult.value = result
        return result
      },
      {
        title: '生成透视表',
        message: '正在执行聚合查询...',
        canCancel: true,
        autoClose: true,
        onSuccess: (result) => {
          if (result.meta.truncated) {
            // 分组数超过上限时只保留前 N 组，总计也只覆盖这些组（审查报告 M-2）
            ElMessage.warning(`分组数 ${Number(result.meta.truncatedFromRows || 0).toLocaleString('zh-CN')} 超过上限，只保留了前 ${Number(result.meta.truncatedToRows || 0).toLocaleString('zh-CN')} 组，总计不含其余分组。请减少行/列字段或加筛选条件`)
            return
          }
          ElMessage.success(`生成成功！共 ${result.meta.rowCount} 行 × ${result.meta.colCount} 列，耗时 ${result.meta.totalTime}ms`)
        }
      }
    )
  }

  return {
    generatePivot,
    waitForPivotResult
  }
}
