<template>
  <div class="analysis-v1-result-frame">
    <iframe
      v-if="srcdoc"
      ref="frameRef"
      title="算法结果"
      sandbox="allow-scripts"
      :srcdoc="srcdoc"
    />
    <div v-else class="analysis-v1-result-error">{{ errorMessage || '正在加载结果' }}</div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

import {
  buildAnalysisResultFrameHtml,
  parseResultFrameLifecycleMessage,
  parseResultFrameRequest,
  type ResultFrameArtifact,
  type ResultFrameAction,
} from './resultFrameRuntime'

const props = defineProps<{
  artifact: ResultFrameArtifact
  executionId: string
  result: Record<string, unknown>
  allowedActions: ResultFrameAction[]
}>()

const emit = defineEmits<{
  'open-transaction-rows': [payload: { rowIds: Array<string | number> }]
}>()

const frameRef = ref<HTMLIFrameElement | null>(null)
const srcdoc = ref('')
const errorMessage = ref('')
const token = crypto.randomUUID()

const runtimeLoaders: Record<string, () => Promise<string>> = {
  vue: () => import('vue/dist/vue.global.prod.js?raw').then(module => module.default),
  'element-plus': () => import('element-plus/dist/index.full.min.js?raw').then(module => module.default),
  echarts: () => import('echarts/dist/echarts.min.js?raw').then(module => module.default),
  '@element-plus/icons-vue': () => import('@element-plus/icons-vue/dist/global.iife.min.js?raw').then(module => module.default),
}

async function loadRuntimeSources(dependencies: string[]): Promise<Record<string, string>> {
  return Object.fromEntries(await Promise.all(dependencies.map(async (dependency) => {
    const loader = runtimeLoaders[dependency]
    if (!loader) throw new Error(`结果页依赖不可用: ${dependency}`)
    return [dependency, await loader()]
  })))
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')
}

async function rebuildFrame() {
  errorMessage.value = ''
  srcdoc.value = ''
  const actualHash = await sha256(`${props.artifact.code}\n${props.artifact.css}`)
  if (actualHash !== props.artifact.codeHash) {
    errorMessage.value = '结果页产物校验失败'
    return
  }
  try {
    const runtimeSources = await loadRuntimeSources(props.artifact.dependencies)
    const elementPlusCss = props.artifact.dependencies.includes('element-plus')
      ? (await import('element-plus/dist/index.css?raw')).default
      : ''
    srcdoc.value = buildAnalysisResultFrameHtml({
      artifact: props.artifact,
      executionId: props.executionId,
      token,
      result: props.result,
      allowedActions: props.allowedActions,
      runtimeSources,
      elementPlusCss,
    })
  } catch (error: any) {
    errorMessage.value = error?.message || '结果页加载失败'
  }
}

async function handleMessage(event: MessageEvent) {
  if (event.source !== frameRef.value?.contentWindow) return
  const lifecycle = parseResultFrameLifecycleMessage(event.data, {
    token,
    executionId: props.executionId,
  })
  if (lifecycle) {
    if (lifecycle.kind === 'analysis-result-error') {
      errorMessage.value = `结果页运行失败：${lifecycle.message}`
      srcdoc.value = ''
    }
    return
  }
  const request = parseResultFrameRequest(event.data, {
    token,
    executionId: props.executionId,
    allowedActions: props.allowedActions,
  })
  if (!request) return
  try {
    let data: any
    if (request.action === 'queryDataset') {
      const response = await window.electronAPI.analysis.getV1DatasetPage(
        props.executionId,
        request.payload.datasetId,
        request.payload.cursor,
        request.payload.limit,
      )
      data = response?.data ?? response
    } else if (request.action === 'openTransactionRows') {
      emit('open-transaction-rows', { rowIds: request.payload.rowIds })
      data = { opened: true }
    } else if (request.action === 'exportDataset') {
      const response = await window.electronAPI.analysis.exportV1Dataset(
        props.executionId,
        request.payload.datasetId,
        request.payload.fileName,
      )
      if (response?.success === false) throw new Error(response.message || '结果导出失败')
      data = response?.data ?? response
    } else {
      ElMessage[request.payload.type](request.payload.message)
      data = { shown: true }
    }
    frameRef.value?.contentWindow?.postMessage({
      kind: 'analysis-result-response', version: 1, token, executionId: props.executionId,
      requestId: request.requestId, ok: true, data,
    }, '*')
  } catch (error: any) {
    frameRef.value?.contentWindow?.postMessage({
      kind: 'analysis-result-response', version: 1, token, executionId: props.executionId,
      requestId: request.requestId, ok: false, error: error?.message || '结果分页失败',
    }, '*')
  }
}

watch(() => [props.artifact.codeHash, props.executionId, props.result, props.allowedActions], () => void rebuildFrame(), { immediate: true, deep: true })
onMounted(() => window.addEventListener('message', handleMessage))
onBeforeUnmount(() => {
  window.removeEventListener('message', handleMessage)
  // 执行的清理归属唯一持有方（usePluginResultHost 的 onScopeDispose/重跑路径），
  // 子组件不再重复 cleanupV1——rerun 时 host 先清、v-if 卸载再清一次的双重释放已移除
})
</script>

<style scoped>
.analysis-v1-result-frame,
.analysis-v1-result-frame iframe {
  width: 100%;
  min-height: 420px;
  height: 100%;
  border: 0;
}

.analysis-v1-result-error {
  display: grid;
  min-height: 420px;
  place-items: center;
  color: #606266;
}
</style>
