<template>
  <el-dialog
    v-model="dialogVisible"
    title="验证并安装算法"
    width="min(880px, 94vw)"
    :close-on-click-modal="false"
    destroy-on-close
    @closed="reset"
  >
    <div class="algorithm-import-toolbar">
      <el-input v-model="filePath" readonly placeholder="选择包含 manifest.json、index.js（result.vue 可选）的算法文件夹">
        <template #append>
          <el-button aria-label="选择算法文件夹" @click="selectFile">
            <el-icon><FolderOpened /></el-icon>
          </el-button>
        </template>
      </el-input>
      <el-button @click="copyAiPrompt">
        <el-icon><CopyDocument /></el-icon>
        复制 AI 提示词
      </el-button>
      <el-button @click="downloadExample">
        <el-icon><Download /></el-icon>
        下载示例算法
      </el-button>
    </div>

    <el-alert
      v-if="error"
      class="algorithm-import-alert"
      :title="error"
      type="error"
      show-icon
      :closable="false"
    />
    <el-alert
      v-else-if="successMsg"
      class="algorithm-import-alert"
      :title="successMsg"
      type="success"
      show-icon
      :closable="false"
    />
    <el-alert
      v-else-if="report"
      class="algorithm-import-alert"
      :title="report.valid ? '验证通过，可以安装' : '验证未通过'"
      :type="report.valid ? 'success' : 'error'"
      show-icon
      :closable="false"
    />

    <template v-if="report?.manifest">
      <el-descriptions class="algorithm-package-summary" :column="3" border size="small">
        <el-descriptions-item label="算法">{{ report.manifest.name }}</el-descriptions-item>
        <el-descriptions-item label="版本">{{ report.packageVersion }}</el-descriptions-item>
        <el-descriptions-item label="结果页">{{ resultModeLabel }}</el-descriptions-item>
        <el-descriptions-item label="算法 ID">{{ report.manifest.id }}</el-descriptions-item>
        <el-descriptions-item label="分析对象">{{ scopeLabel }}</el-descriptions-item>
        <el-descriptions-item label="安装操作">
          {{ report.replacement.willReplace ? `覆盖 ${report.replacement.installedVersion}` : '新安装' }}
        </el-descriptions-item>
      </el-descriptions>

      <section class="algorithm-report-section">
        <div class="algorithm-section-title">合成验证</div>
        <el-table :data="report.dryRuns" border size="small" max-height="220">
          <el-table-column prop="id" label="场景" min-width="180" />
          <el-table-column label="类型" width="100">
            <template #default="{ row }">{{ dryRunKindLabel(row.kind) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.success ? 'success' : 'danger'" effect="plain">
                {{ row.success ? '通过' : '失败' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="durationMs" label="耗时" width="100">
            <template #default="{ row }">{{ row.durationMs }} ms</template>
          </el-table-column>
          <el-table-column prop="error" label="错误" min-width="220" show-overflow-tooltip />
        </el-table>
      </section>

      <section class="algorithm-report-section">
        <div class="algorithm-section-title">数据权限</div>
        <el-table :data="capabilityRows" border size="small" max-height="220">
          <el-table-column prop="dataType" label="数据类型" width="130" />
          <el-table-column label="必需字段" min-width="260" show-overflow-tooltip>
            <template #default="{ row }">{{ row.requiredFields.join('、') || '-' }}</template>
          </el-table-column>
          <el-table-column label="可选字段" min-width="260" show-overflow-tooltip>
            <template #default="{ row }">{{ row.optionalFields.join('、') || '-' }}</template>
          </el-table-column>
        </el-table>
      </section>

      <div v-if="report.errors.length" class="algorithm-message-list is-error">
        <div v-for="message in report.errors" :key="message">{{ message }}</div>
      </div>
      <div v-if="report.warnings.length" class="algorithm-message-list is-warning">
        <div v-for="message in report.warnings" :key="message">{{ message }}</div>
      </div>
    </template>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button :disabled="!filePath" :loading="validating" @click="validatePackage">
        <el-icon><CircleCheck /></el-icon>
        验证
      </el-button>
      <el-button type="primary" :disabled="!canInstall" :loading="installing" @click="installPackage">
        <el-icon><Download /></el-icon>
        {{ report?.replacement.willReplace ? '覆盖安装' : '安装' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, CopyDocument, Download, FolderOpened } from '@element-plus/icons-vue'
import { useAlgorithmImport } from './useAlgorithmImport'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  success: []
}>()

const dialogVisible = computed({
  get: () => props.visible,
  set: value => emit('update:visible', value),
})

const close = () => {
  dialogVisible.value = false
}

const {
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
} = useAlgorithmImport(() => {
  emit('success')
  close()
})

const capabilityRows = computed(() => Object.entries(report.value?.manifest?.capabilities.data || {})
  .map(([dataType, capability]) => ({ dataType, ...capability })))
const resultModeLabel = computed(() => report.value?.manifest?.result.mode === 'vue' ? 'Vue 沙箱页' : '通用表格')
const scopeLabel = computed(() => {
  const scope = report.value?.manifest?.scope
  if (!scope) return '-'
  if (scope.allowGlobal) return '允许全案'
  return `${scope.subjectTypes.join('、')} · ${scope.minSelections}-${scope.maxSelections} 个`
})

const dryRunKindLabel = (kind: string) => ({ empty: '空数据', match: '正常命中', cancel: '取消' }[kind] || kind)
</script>

<style scoped>
.algorithm-import-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(2, auto);
  gap: 12px;
  align-items: center;
}

.algorithm-import-alert,
.algorithm-package-summary,
.algorithm-report-section,
.algorithm-message-list {
  margin-top: 16px;
}

.algorithm-section-title {
  margin-bottom: 8px;
  color: #303133;
  font-size: 14px;
  font-weight: 600;
}

.algorithm-message-list {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border-left: 3px solid;
  font-size: 13px;
  line-height: 1.5;
}

.algorithm-message-list.is-error {
  border-color: #f56c6c;
  color: #c45656;
  background: #fef0f0;
}

.algorithm-message-list.is-warning {
  border-color: #e6a23c;
  color: #946200;
  background: #fdf6ec;
}

@media (max-width: 640px) {
  .algorithm-import-toolbar {
    grid-template-columns: 1fr;
  }
}
</style>
