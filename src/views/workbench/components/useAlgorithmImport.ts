import { computed, ref } from 'vue'
import { strToU8, zipSync } from 'fflate'
import type { AnalysisPluginV1ValidationReport } from '../../../../electron/common/analysisPluginV1'
import exampleManifest from '../../../../docs/analysis-plugins/examples/large-transfer-analysis/manifest.json?raw'
import exampleAlgorithm from '../../../../docs/analysis-plugins/examples/large-transfer-analysis/index.js?raw'
import exampleResult from '../../../../docs/analysis-plugins/examples/large-transfer-analysis/result.vue?raw'
import { downloadBlob } from '../../../utils/download'
import { buildAnalysisPluginAiPrompt } from './analysisPluginAiPrompt'

const EXAMPLE_ALGORITHM_FILES = [
  { name: 'manifest.json', content: exampleManifest },
  { name: 'index.js', content: exampleAlgorithm },
  { name: 'result.vue', content: exampleResult },
]
const EXAMPLE_ARCHIVE_NAME = 'large-transfer-analysis.zip'

export function createExampleArchive(): Uint8Array {
  const files = Object.fromEntries(
    EXAMPLE_ALGORITHM_FILES.map(file => [file.name, strToU8(file.content)]),
  )
  return zipSync(files, { level: 9 })
}

function copyToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function selectedFilePath(result: any): string {
  if (typeof result === 'string') return result
  if (Array.isArray(result)) return String(result[0] || '')
  if (result && !result.canceled && Array.isArray(result.filePaths)) return String(result.filePaths[0] || '')
  return ''
}

export function useAlgorithmImport(onSuccess: () => void) {
  const filePath = ref('')
  const validating = ref(false)
  const installing = ref(false)
  const error = ref('')
  const successMsg = ref('')
  const report = ref<AnalysisPluginV1ValidationReport | null>(null)

  const canInstall = computed(() => Boolean(report.value?.valid && report.value.packageHash))

  const reset = () => {
    filePath.value = ''
    error.value = ''
    successMsg.value = ''
    report.value = null
  }

  const selectFile = async () => {
    try {
      const result = await window.electronAPI.file.selectDirectory({
        title: '选择包含 manifest.json 与 index.js 的算法文件夹',
      }) as any
      const selected = selectedFilePath(result)
      if (!selected) return
      filePath.value = selected
      report.value = null
      error.value = ''
      successMsg.value = ''
    } catch (err: any) {
      error.value = `选择文件失败：${err?.message || String(err)}`
    }
  }

  const validatePackage = async () => {
    if (!filePath.value) return
    validating.value = true
    error.value = ''
    successMsg.value = ''
    try {
      const response = await window.electronAPI.analysis.validateV1Package(filePath.value)
      if (response?.success === false) throw new Error(response.message || '算法包验证失败')
      report.value = response.data || null
      if (!report.value) throw new Error('验证服务未返回报告')
      if (!report.value.valid) error.value = report.value.errors[0] || '算法包验证未通过'
    } catch (err: any) {
      report.value = null
      error.value = err?.message || '算法包验证失败'
    } finally {
      validating.value = false
    }
  }

  const installPackage = async () => {
    if (!filePath.value || !report.value?.packageHash || !report.value.valid) return
    installing.value = true
    error.value = ''
    try {
      const response = await window.electronAPI.analysis.installV1Package(
        filePath.value,
        report.value.packageHash,
      )
      if (response?.success === false) throw new Error(response.message || '算法包安装失败')
      const result = response.data
      if (!result?.installed) {
        report.value = result?.report || report.value
        throw new Error(result?.report?.errors?.[0] || '算法包安装失败')
      }
      successMsg.value = result.plugin
        ? `${result.plugin.name} ${result.plugin.packageVersion} 安装成功`
        : '算法安装成功'
      onSuccess()
    } catch (err: any) {
      error.value = err?.message || '算法包安装失败'
    } finally {
      installing.value = false
    }
  }

  const copyAiPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildAnalysisPluginAiPrompt())
      successMsg.value = 'AI 编写提示词已复制'
      error.value = ''
    } catch (err: any) {
      error.value = `复制失败：${err?.message || String(err)}`
    }
  }

  const downloadExample = () => {
    try {
      const archive = createExampleArchive()
      downloadBlob(
        EXAMPLE_ARCHIVE_NAME,
        new Blob([copyToArrayBuffer(archive)], { type: 'application/zip' }),
      )
      successMsg.value = '示例算法 ZIP 已下载，解压后可直接查看 manifest、index 和 result'
      error.value = ''
    } catch (err: any) {
      error.value = `下载示例失败：${err?.message || String(err)}`
    }
  }

  return {
    filePath,
    validating,
    installing,
    error,
    successMsg,
    report,
    canInstall,
    reset,
    selectFile,
    validatePackage,
    installPackage,
    copyAiPrompt,
    downloadExample,
  }
}
