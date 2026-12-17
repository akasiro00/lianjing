import { onMounted, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import type { StoragePathKey, StoragePathMap, StoragePathSectionConfig } from './types'

interface IpcResponseLike<T> {
  success?: boolean
  data?: T
  message?: string
  requiresRestart?: boolean
}

type ResponseLike<T> = T | IpcResponseLike<T>

const storagePathSections: StoragePathSectionConfig[] = [
  {
    key: 'caseData',
    label: '当前存储路径',
    description: '案件数据库文件将存储在此路径的 cases/ 子文件夹中',
    selectTitle: '选择案件数据存储路径',
    setErrorMessage: '设置存储路径失败',
    successMessage: '存储路径已更新'
  },
  {
    key: 'mainDb',
    heading: '系统数据库路径',
    label: '当前数据库路径',
    description: '存储全局配置和系统数据的核心数据库文件 (cases.db)',
    selectTitle: '选择系统数据库存储路径（cases.db）',
    setErrorMessage: '设置系统数据库路径失败',
    successMessage: '系统数据库路径已更新',
    restartMessage: '系统数据库路径已更新，需要重启应用才能生效',
    restartDuration: 8000,
    showRestartClose: true,
    divider: true,
    reloadAfterSet: true,
    legacyConnectivityProbe: true
  },
  {
    key: 'log',
    heading: '日志文件路径',
    label: '当前日志路径',
    description: '日志文件将存储在此路径下的 app.log 文件中',
    selectTitle: '选择日志文件存储路径',
    setErrorMessage: '设置日志路径失败',
    successMessage: '日志路径已更新',
    restartMessage: '日志路径已更新，需要重启应用才能生效',
    restartDuration: 5000,
    divider: true
  }
]

const warningItems = [
  { text: '更改存储路径不会自动迁移现有数据' },
  { text: '请确保新路径有足够的磁盘空间' },
  { text: '建议在更改前备份重要案件数据' },
  { text: '修改日志路径后，必须重启应用才能生效', strong: true }
]

const isObjectResponse = <T>(response: ResponseLike<T>): response is IpcResponseLike<T> => {
  return typeof response === 'object' && response !== null && ('success' in response || 'data' in response || 'message' in response)
}

const normalizeResponse = <T>(response: ResponseLike<T>) => {
  if (isObjectResponse(response)) {
    return {
      success: response.success !== false,
      data: response.data,
      message: response.message,
      requiresRestart: response.requiresRestart
    }
  }

  return {
    success: Boolean(response),
    data: response,
    message: undefined,
    requiresRestart: false
  }
}

const getErrorMessage = (error: unknown) => {
  return error instanceof Error ? error.message : String(error)
}

export function useStorageSettings() {
  const paths = reactive<StoragePathMap>({
    caseData: '',
    mainDb: '',
    log: ''
  })

  const getPath = async (key: StoragePathKey) => {
    const api = window.electronAPI.config
    if (key === 'caseData') return api.getStoragePath()
    if (key === 'mainDb') return api.getMainDbPath()
    return api.getLogPath()
  }

  const setPath = async (key: StoragePathKey, path: string) => {
    const api = window.electronAPI.config
    if (key === 'caseData') return api.setStoragePath(path)
    if (key === 'mainDb') return api.setMainDbPath(path)
    return api.setLogPath(path)
  }

  const loadPath = async (key: StoragePathKey) => {
    const section = storagePathSections.find((item) => item.key === key)
    try {
      const response = normalizeResponse<string>(await getPath(key))
      paths[key] = response.success && response.data ? response.data : '加载失败'

      if (!response.success && section) {
        ElMessage.error(`加载${section.label}失败: ${response.message || '未知错误'}`)
      }
    } catch (error) {
      logger.error(`Failed to load storage path "${key}":`, error)
      paths[key] = '加载失败'
      ElMessage.error(`加载路径失败: ${getErrorMessage(error)}`)
    }
  }

  const loadAllPaths = async () => {
    await Promise.all(storagePathSections.map((section) => loadPath(section.key)))
  }

  const runLegacyConnectivityProbe = async () => {
    try {
      await window.electronAPI.file.readText('DUMMY_CHECK')
    } catch {
      // 保留旧逻辑的连通性探测行为，失败不影响路径更新。
    }
  }

  const selectPath = async (key: StoragePathKey) => {
    const section = storagePathSections.find((item) => item.key === key)
    if (!section) return

    try {
      const selectedPath = await window.electronAPI.file.selectDirectory({
        title: section.selectTitle
      })

      if (!selectedPath) return
      if (section.legacyConnectivityProbe) await runLegacyConnectivityProbe()

      const response = normalizeResponse<boolean>(await setPath(key, selectedPath))
      if (!response.success) {
        ElMessage.error(`${section.setErrorMessage}: ${response.message || '未知错误'}`)
        return
      }

      if (section.reloadAfterSet) {
        await loadPath(key)
      } else {
        paths[key] = selectedPath
      }

      if (response.requiresRestart && section.restartMessage) {
        ElMessage.warning({
          message: section.restartMessage,
          duration: section.restartDuration,
          showClose: section.showRestartClose
        })
      } else {
        ElMessage.success(section.successMessage)
      }
    } catch (error) {
      logger.error(`Failed to update storage path "${key}":`, error)
      ElMessage.error(`${section.setErrorMessage}: ${getErrorMessage(error)}`)
    }
  }

  onMounted(loadAllPaths)

  return {
    sections: storagePathSections,
    paths,
    warningItems,
    selectPath
  }
}
