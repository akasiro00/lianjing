import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  buildErrorTableColumns,
  buildLocalErrors,
  cloneCorrectedRows,
  isEditableField,
  resolveErrorColumns,
} from './importErrorUtils'
import type {
  FieldDefinition,
  ImportErrorFile,
  UseImportErrorCorrectionOptions,
} from './importErrorTypes'

export function useImportErrorCorrection(options: UseImportErrorCorrectionOptions) {
  const localErrors = ref<ImportErrorFile[]>([])
  const activeFileKey = ref('')

  const batchEditVisible = ref(false)
  const batchEditForm = ref({ field: '', value: '' })
  const batchEditColumns = ref<FieldDefinition[]>([])
  const currentBatchFileKey = ref('')

  const copyColumnVisible = ref(false)
  const copyColumnForm = ref({ source: '', target: '' })

  const findFile = (key: string) => localErrors.value.find((item) => item.key === key)

  const activateFirstFile = () => {
    activeFileKey.value = localErrors.value[0]?.key || ''
  }

  const resolvedColumns = (fileError: ImportErrorFile) =>
    resolveErrorColumns(fileError, options.fieldDefinitionsMap())

  const getColumns = (fileError: ImportErrorFile) =>
    buildErrorTableColumns(fileError, options.fieldDefinitionsMap())

  const openBatchEdit = (fileError: ImportErrorFile) => {
    currentBatchFileKey.value = fileError.key
    batchEditColumns.value = resolvedColumns(fileError)
    batchEditForm.value = { field: '', value: '' }
    batchEditVisible.value = true
  }

  const applyBatchEdit = () => {
    if (!batchEditForm.value.field) {
      ElMessage.warning('请选择要修改的字段')
      return
    }

    const fileData = findFile(currentBatchFileKey.value)
    if (!fileData) return

    let count = 0
    const fieldKey = batchEditForm.value.field

    fileData.errors.forEach((rowError) => {
      if (isEditableField(rowError, fieldKey)) {
        rowError.row[fieldKey] = batchEditForm.value.value
        count += 1
      }
    })

    ElMessage.success(`已批量修改 ${count} 条数据`)
    batchEditVisible.value = false
  }

  const openCopyColumn = (fileError: ImportErrorFile) => {
    currentBatchFileKey.value = fileError.key
    batchEditColumns.value = resolvedColumns(fileError)
    copyColumnForm.value = { source: '', target: '' }
    copyColumnVisible.value = true
  }

  const applyCopyColumn = () => {
    if (!copyColumnForm.value.source || !copyColumnForm.value.target) {
      ElMessage.warning('请选择源字段和目标字段')
      return
    }

    if (copyColumnForm.value.source === copyColumnForm.value.target) {
      ElMessage.warning('源字段和目标字段不能相同')
      return
    }

    const fileData = findFile(currentBatchFileKey.value)
    if (!fileData) return

    let count = 0
    const { source, target } = copyColumnForm.value

    fileData.errors.forEach((rowError) => {
      if (isEditableField(rowError, target)) {
        rowError.row[target] = rowError.row[source] ?? ''
        count += 1
      }
    })

    ElMessage.success(`已复制并修改 ${count} 条数据`)
    copyColumnVisible.value = false
  }

  const discardFile = async (key: string) => {
    const fileData = findFile(key)
    if (!fileData) return

    try {
      const confirmMessage = fileData.importedCount === 0
        ? '当前文件尚无有效数据入库，放弃这些错误数据后本次将不会导入任何数据。确定放弃吗？'
        : '确定放弃此文件的剩余错误数据吗？（已成功导入的有效数据不会受影响）'
      await ElMessageBox.confirm(confirmMessage, '确认放弃', { type: 'warning' })
      localErrors.value = localErrors.value.filter((item) => item.key !== key)
      options.emitDiscardFile?.({
        originalPath: fileData.originalPath,
        sheetName: fileData.sheetName,
      })

      if (localErrors.value.length === 0) {
        options.visible.value = false
      } else {
        activateFirstFile()
      }
    } catch (e) {
      // User canceled.
    }
  }

  const retryFile = (key: string) => {
    const fileData = findFile(key)
    if (!fileData) return

    options.emitRetry({
      key,
      originalPath: fileData.originalPath,
      sheetName: fileData.sheetName,
      dataType: fileData.dataType,
      data: cloneCorrectedRows(fileData),
    })
  }

  const removeTab = (key: string) => {
    localErrors.value = localErrors.value.filter((item) => item.key !== key)

    if (localErrors.value.length === 0) {
      options.visible.value = false
      ElMessage.success('修正数据已成功导入')
      return
    }

    activateFirstFile()
    ElMessage.success('当前文件数据已导入')
  }

  const handleClose = () => {
    if (localErrors.value.length === 0) {
      options.visible.value = false
      return
    }

    ElMessageBox.confirm('还有未处理的错误数据，关闭将放弃这些数据。确定关闭吗？', '确认', { type: 'warning' })
      .then(() => {
        options.visible.value = false
        options.emitDiscardRemaining()
      })
      .catch(() => {})
  }

  watch(options.errors, (newValue) => {
    localErrors.value = newValue?.length ? buildLocalErrors(newValue) : []
    activateFirstFile()
  }, { immediate: true, deep: true })

  return {
    localErrors,
    activeFileKey,
    batchEditVisible,
    batchEditForm,
    batchEditColumns,
    copyColumnVisible,
    copyColumnForm,
    getColumns,
    isEditable: isEditableField,
    openBatchEdit,
    applyBatchEdit,
    openCopyColumn,
    applyCopyColumn,
    discardFile,
    retryFile,
    removeTab,
    handleClose,
  }
}
