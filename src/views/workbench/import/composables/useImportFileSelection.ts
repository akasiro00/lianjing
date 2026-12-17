import { ref } from 'vue'
import { logger } from '@/utils/logger'

const resolveFilePath = (file: File) => {
  const fileWithPath = file as File & { path?: string }
  if (fileWithPath.path) return fileWithPath.path

  if (!window.electronAPI?.file.getPathForFile) return ''

  try {
    return window.electronAPI.file.getPathForFile(file) || ''
  } catch (error) {
    logger.warn('[Import] Failed to resolve dropped file path', error)
    return ''
  }
}

type ImportFileSelectionResult = string[] | {
  canceled?: boolean
  filePaths?: string[]
} | null | undefined

const normalizeSelectedPaths = (result: ImportFileSelectionResult) => {
  if (Array.isArray(result)) return result
  if (result?.canceled) return []
  return result?.filePaths || []
}

export function useImportFileSelection(onFilesSelected: (paths: string[]) => void) {
  const isDragOver = ref(false)

  const emitFilePaths = (paths: string[]) => {
    if (paths.length > 0) onFilesSelected(paths)
  }

  const processDroppedFiles = (files?: FileList | null) => {
    if (!files?.length) return

    const paths = Array.from(files)
      .map(resolveFilePath)
      .filter(Boolean)

    emitFilePaths(paths)
  }

  const onDragOver = () => {
    isDragOver.value = true
  }

  const onDragLeave = () => {
    isDragOver.value = false
  }

  const handleDrop = (event: DragEvent) => {
    isDragOver.value = false
    processDroppedFiles(event.dataTransfer?.files)
  }

  const triggerSelect = async () => {
    if (!window.electronAPI) return

    try {
      const result = await window.electronAPI.file.selectImportFile({
        title: '导入数据 (支持批量)',
        filters: [
          { name: '数据表格', extensions: ['xlsx', 'xls', 'csv'] },
          { name: '所有文件', extensions: ['*'] },
        ],
      })

      emitFilePaths(normalizeSelectedPaths(result))
    } catch (error) {
      logger.error(String(error))
    }
  }

  return {
    isDragOver,
    onDragOver,
    onDragLeave,
    handleDrop,
    triggerSelect,
  }
}
