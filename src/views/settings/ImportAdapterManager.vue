<template>
  <div :class="['import-adapter-manager', { 'is-embedded': embedded }]">
    <header class="adapter-manager-header">
      <div>
        <h2>导入适配器</h2>
        <span class="adapter-count">{{ adapters.length }} 个适配器</span>
      </div>
      <div class="adapter-manager-actions">
        <el-button @click="openAdapterDirectory('user')">
          <el-icon><FolderOpened /></el-icon>
          用户目录
        </el-button>
        <el-button @click="openAdapterDirectory('reference')">
          <el-icon><FolderOpened /></el-icon>
          参考目录
        </el-button>
        <el-button @click="guideVisible = true">
          <el-icon><Document /></el-icon>
          编写规范
        </el-button>
        <el-button :loading="loading" @click="loadAdapters">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
        <el-button type="primary" @click="openInstallDialog">
          <el-icon><Upload /></el-icon>
          导入适配包
        </el-button>
      </div>
    </header>

    <el-table
      v-loading="loading"
      :data="adapters"
      row-key="id"
      height="100%"
      class="adapter-table"
    >
      <el-table-column label="适配器" min-width="220">
        <template #default="{ row }">
          <div class="adapter-name-cell">
            <strong>{{ row.name }}</strong>
            <span>{{ row.id }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="packageVersion" label="版本" width="110">
        <template #default="{ row }">{{ row.packageVersion || '-' }}</template>
      </el-table-column>
      <el-table-column label="来源" width="100">
        <template #default="{ row }">
          <el-tag :type="row.source === 'system' ? 'info' : 'success'" effect="plain">
            {{ row.source === 'system' ? '内置' : '用户' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="文件类型" min-width="150">
        <template #default="{ row }">{{ row.fileTypes.join(' / ').toUpperCase() }}</template>
      </el-table-column>
      <el-table-column label="关联模板" min-width="180">
        <template #default="{ row }">{{ row.recommendedTemplateId || '-' }}</template>
      </el-table-column>
      <el-table-column prop="installedAt" label="安装时间" width="180">
        <template #default="{ row }">{{ formatDateTime(row.installedAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="84" fixed="right" align="center">
        <template #default="{ row }">
          <el-tooltip :content="row.source === 'system' ? '内置适配器不可删除' : '删除适配器'">
            <span>
              <el-button
                :disabled="row.source === 'system'"
                type="danger"
                text
                circle
                :aria-label="`删除 ${row.name}`"
                @click="removeAdapter(row)"
              >
                <el-icon><Delete /></el-icon>
              </el-button>
            </span>
          </el-tooltip>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="installVisible"
      title="验证并安装适配包"
      width="min(1080px, 92vw)"
      destroy-on-close
      @closed="resetInstallDialog"
    >
      <div class="adapter-file-selectors">
        <label>
          <span>JSON 适配包</span>
          <el-input v-model="packagePath" readonly placeholder="选择 import-adapter/v1 或 v2 JSON 文件">
            <template #append>
              <el-button aria-label="选择 JSON 适配包" @click="selectPackageFile">
                <el-icon><FolderOpened /></el-icon>
              </el-button>
            </template>
          </el-input>
        </label>
        <label>
          <span>异常格式样本</span>
          <el-input v-model="sampleFilePath" readonly placeholder="选择需要适配的 Excel 或 CSV 样本">
            <template #append>
              <el-button aria-label="选择异常格式样本" @click="selectSampleFile">
                <el-icon><FolderOpened /></el-icon>
              </el-button>
            </template>
          </el-input>
        </label>
      </div>

      <el-alert
        v-if="validationReport"
        :title="validationReport.valid ? '验证通过，可安装' : '验证未通过'"
        :type="validationReport.valid ? 'success' : 'error'"
        :closable="false"
        show-icon
        class="adapter-validation-alert"
      />

      <template v-if="validationReport">
        <el-descriptions :column="4" border size="small" class="adapter-validation-summary">
          <el-descriptions-item label="适配器">
            {{ validationReport.packageInfo?.name || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="命中 Sheet">{{ validationReport.sheetName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="置信度">{{ validationReport.confidence ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="候选流水">{{ validationReport.rowCount }}</el-descriptions-item>
          <el-descriptions-item label="Dry-run 写入">{{ validationReport.importedCount }}</el-descriptions-item>
          <el-descriptions-item label="重复">{{ validationReport.duplicateCount }}</el-descriptions-item>
          <el-descriptions-item label="跳过">{{ validationReport.skippedCount }}</el-descriptions-item>
          <el-descriptions-item label="正式库写入">0（已回滚）</el-descriptions-item>
        </el-descriptions>

        <div v-if="validationReport.errors.length" class="adapter-message-list is-error">
          <div v-for="message in validationReport.errors" :key="message">{{ message }}</div>
        </div>
        <div v-if="validationReport.warnings.length" class="adapter-message-list is-warning">
          <div v-for="message in validationReport.warnings" :key="message">{{ message }}</div>
        </div>

        <section v-if="validationReport.datasetSummaries?.length" class="adapter-preview-section">
          <div class="adapter-preview-heading">数据集识别</div>
          <el-table :data="validationReport.datasetSummaries" border size="small" max-height="220">
            <el-table-column prop="id" label="数据集" min-width="160" />
            <el-table-column label="角色" width="110">
              <template #default="{ row }">{{ row.role === 'transaction' ? '交易' : '辅助' }}</template>
            </el-table-column>
            <el-table-column label="来源 Sheet" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">{{ row.sheetNames.filter(Boolean).join('、') || '-' }}</template>
            </el-table-column>
            <el-table-column prop="rowCount" label="记录数" width="100" />
          </el-table>
        </section>

        <section v-if="validationReport.resolutionEvidence?.length" class="adapter-preview-section">
          <div class="adapter-preview-heading">字段关联来源</div>
          <el-table :data="validationReport.resolutionEvidence" border size="small" max-height="260">
            <el-table-column prop="transactionRowNumber" label="流水行" width="90" />
            <el-table-column label="补全字段" min-width="140">
              <template #default="{ row }">{{ fieldLabel(row.targetField) }}</template>
            </el-table-column>
            <el-table-column label="来源" min-width="230" show-overflow-tooltip>
              <template #default="{ row }">
                {{ row.sourceSheetName || '-' }} · {{ row.sourceField }} · 第 {{ row.sourceRowNumber }} 行
              </template>
            </el-table-column>
            <el-table-column label="关系链" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">{{ row.relationIds.join(' → ') || '交易行直接值' }}</template>
            </el-table-column>
          </el-table>
        </section>

        <section v-if="previewColumns.length" class="adapter-preview-section">
          <div class="adapter-preview-heading">标准字段预览</div>
          <el-table :data="validationReport.previewRows" border size="small" max-height="300">
            <el-table-column
              v-for="column in previewColumns"
              :key="column"
              :prop="column"
              :label="fieldLabel(column)"
              min-width="150"
              show-overflow-tooltip
            />
          </el-table>
        </section>
      </template>

      <template #footer>
        <el-button @click="installVisible = false">取消</el-button>
        <el-button
          :disabled="!canValidate"
          :loading="validating"
          @click="validateAdapter"
        >
          <el-icon><CircleCheck /></el-icon>
          验证
        </el-button>
        <el-button
          :disabled="!sampleFilePath"
          :loading="buildingAiPrompt"
          @click="copySampleAiPrompt"
        >
          <el-icon><MagicStick /></el-icon>
          复制脱敏 AI 提示词
        </el-button>
        <el-button
          type="primary"
          :disabled="!validationReport?.valid"
          :loading="installing"
          @click="installAdapter"
        >
          <el-icon><Download /></el-icon>
          安装
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="guideVisible" title="导入适配包编写规范" width="760px">
      <el-steps :active="4" finish-status="success" simple>
        <el-step title="提取结构" />
        <el-step title="编写 JSON" />
        <el-step title="样本验证" />
        <el-step title="安装" />
      </el-steps>
      <div class="adapter-guide-version">
        <el-segmented v-model="guideSchemaVersion" :options="guideSchemaOptions" />
      </div>
      <el-alert
        :title="guideSchemaDescription.title"
        :description="guideSchemaDescription.description"
        type="info"
        :closable="false"
        show-icon
        class="adapter-validation-alert"
      />
      <pre class="adapter-guide-code">{{ adapterSkeleton }}</pre>
      <template #footer>
        <el-button @click="copyAiPrompt">
          <el-icon><CopyDocument /></el-icon>
          复制 AI 提示词
        </el-button>
        <el-button type="primary" @click="guideVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  CircleCheck,
  CopyDocument,
  Delete,
  Document,
  Download,
  FolderOpened,
  MagicStick,
  Refresh,
  Upload,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type {
  ImportAdapterPackageInfo,
  ImportAdapterValidationReport,
} from '../../../electron/common/types'
import { useCaseStore } from '@/stores/case'
import { getDataConfig } from '@/utils/fields'

withDefaults(defineProps<{
  embedded?: boolean
}>(), {
  embedded: false,
})

const caseStore = useCaseStore()
const loading = ref(false)
const validating = ref(false)
const installing = ref(false)
const buildingAiPrompt = ref(false)
const installVisible = ref(false)
const guideVisible = ref(false)
const packagePath = ref('')
const sampleFilePath = ref('')
const adapters = ref<ImportAdapterPackageInfo[]>([])
const validationReport = ref<ImportAdapterValidationReport | null>(null)
const guideSchemaVersion = ref<'v1' | 'v2'>('v1')
const guideSchemaOptions = [
  { label: 'v1 单 Sheet', value: 'v1' },
  { label: 'v2 多 Sheet', value: 'v2' },
]

const v1AdapterSkeleton = `{
  "schemaVersion": "import-adapter/v1",
  "packageVersion": "1.0.0",
  "id": "bank_name_statement",
  "name": "某银行流水适配器",
  "dataType": "bank",
  "fileTypes": ["xlsx", "xls"],
  "adapter": {
    "detect": {
      "header": {
        "scanRows": 50,
        "expectedHeaders": ["交易时间", "流水号", "摘要", "交易金额", "余额"],
        "requiredHeaders": ["交易时间", "交易金额"],
        "minMatches": 4
      },
      "titleHints": [],
      "contextHints": [],
      "confidence": { "withContext": 90, "withoutContext": 72 },
      "reason": "识别到某银行流水表头"
    },
    "normalize": {
      "header": {
        "scanRows": 50,
        "expectedHeaders": ["交易时间", "流水号", "摘要", "交易金额", "余额"],
        "requiredHeaders": ["交易时间", "交易金额"],
        "minMatches": 4
      },
      "contextRows": {
        "includeRowsBeforeHeader": true,
        "includeContextRowsAfterHeader": false
      },
      "dataRows": {
        "skipBlankRows": true,
        "skipRepeatedHeader": true,
        "skipContextRows": true,
        "stopAtFirstBlankAfterData": true,
        "footerStartHints": ["机构名称", "制表人", "日期", "操作员"]
      }
    }
  },
  "templates": [{
    "id": "bank_name_template",
    "name": "某银行流水模板",
    "mappings": {
      "户名": "account_name",
      "账号/卡号": "account",
      "账号": "account",
      "卡号": "card_number",
      "交易时间": "transaction_time",
      "交易金额": "amount",
      "账户余额": "balance",
      "余额": "balance"
    },
    "columnSplits": [],
    "debitCreditMappings": {}
  }]
}`

const v2AdapterSkeleton = `{
  "schemaVersion": "import-adapter/v2",
  "packageVersion": "1.0.0",
  "id": "bank_name_workbook_statement",
  "name": "某银行多 Sheet 流水适配器",
  "dataType": "bank",
  "fileTypes": ["xlsx", "xls"],
  "workbook": {
    "transactionDataset": "transactions",
    "datasets": [
      {
        "id": "account_lookup",
        "role": "lookup",
        "detect": {
          "header": {
            "scanRows": 30,
            "expectedHeaders": ["户名", "账号", "卡号", "联系电话"],
            "requiredHeaders": ["账号"],
            "minMatches": 2
          },
          "sheetNameHints": ["账户"],
          "confidence": { "withContext": 94, "withoutContext": 82 },
          "reason": "识别到账户辅助数据集"
        },
        "extract": {
          "kind": "table",
          "header": {
            "scanRows": 30,
            "expectedHeaders": ["户名", "账号", "卡号", "联系电话"],
            "requiredHeaders": ["账号"],
            "minMatches": 2
          }
        },
        "fields": {
          "account_name": ["户名", "客户名称"],
          "account": ["账号", "银行账号"],
          "card_number": ["卡号", "银行卡号"],
          "phone": ["联系电话", "手机号码"]
        }
      },
      {
        "id": "transactions",
        "role": "transaction",
        "detect": {
          "header": {
            "scanRows": 50,
            "expectedHeaders": ["交易时间", "交易账号", "交易金额", "余额"],
            "requiredHeaders": ["交易时间", "交易账号", "交易金额"],
            "minMatches": 4
          },
          "sheetNameHints": ["交易明细"],
          "confidence": { "withContext": 96, "withoutContext": 88 },
          "reason": "识别到交易数据集"
        },
        "extract": {
          "kind": "table",
          "header": {
            "scanRows": 50,
            "expectedHeaders": ["交易时间", "交易账号", "交易金额", "余额"],
            "requiredHeaders": ["交易时间", "交易账号", "交易金额"],
            "minMatches": 4
          }
        },
        "fields": {
          "transaction_time": ["交易时间"],
          "account": ["交易账号", "账号"],
          "amount": ["交易金额"],
          "balance": ["余额", "交易后余额"]
        }
      }
    ],
    "relations": [{
      "id": "transaction_to_account",
      "from": { "dataset": "transactions", "field": "account" },
      "to": { "dataset": "account_lookup", "field": "account" },
      "normalizer": "account_number",
      "cardinality": "many_to_one"
    }],
    "enrichments": [
      {
        "targetField": "account_name",
        "required": true,
        "sources": [{
          "dataset": "account_lookup",
          "field": "account_name",
          "via": ["transaction_to_account"],
          "validator": "non_empty"
        }]
      },
      {
        "targetField": "card_number",
        "required": true,
        "sources": [{
          "dataset": "account_lookup",
          "field": "card_number",
          "via": ["transaction_to_account"],
          "validator": "card_number"
        }]
      },
      {
        "targetField": "phone",
        "sources": [{
          "dataset": "account_lookup",
          "field": "phone",
          "via": ["transaction_to_account"],
          "validator": "phone"
        }]
      }
    ]
  },
  "templates": [{
    "id": "bank_name_workbook_template",
    "name": "某银行多 Sheet 流水模板",
    "mappings": {
      "account_name": "account_name",
      "account": "account",
      "card_number": "card_number",
      "phone": "phone",
      "transaction_time": "transaction_time",
      "amount": "amount",
      "balance": "balance"
    },
    "columnSplits": [],
    "debitCreditMappings": {}
  }]
}`

const adapterSkeleton = computed(() => (
  guideSchemaVersion.value === 'v2' ? v2AdapterSkeleton : v1AdapterSkeleton
))

const guideSchemaDescription = computed(() => guideSchemaVersion.value === 'v2'
  ? {
      title: 'v2：数据集字段通过精确关系补全到交易记录',
      description: '用于跨 Sheet 字段、键值辅助表或多个交易 Sheet。fields 是数据集字段到原始表头别名，模板 mappings 是数据集字段到系统字段 key。',
    }
  : {
      title: 'v1：mappings 的方向是原始表头或上下文标签到系统字段 key',
      description: '用于单个交易 Sheet，或多 Sheet 文件中只需选择一个独立交易 Sheet、不需要跨 Sheet 关联的情况。',
    })

const canValidate = computed(() => (
  Boolean(packagePath.value && sampleFilePath.value && caseStore.currentCaseId)
))

const previewColumns = computed(() => {
  const rows = validationReport.value?.previewRows || []
  return [...new Set(rows.flatMap(row => Object.keys(row)))].slice(0, 20)
})

const unwrapSelectedFile = (result: any): string => (
  result && !result.canceled && Array.isArray(result.filePaths) ? result.filePaths[0] || '' : ''
)

const loadAdapters = async () => {
  loading.value = true
  try {
    const response = await window.electronAPI.config.listImportAdapters()
    if (!response.success) throw new Error(response.message || '读取适配器失败')
    adapters.value = response.data || []
  } catch (error: any) {
    ElMessage.error(error.message || '读取适配器失败')
  } finally {
    loading.value = false
  }
}

const openAdapterDirectory = async (kind: 'user' | 'reference') => {
  const response = await window.electronAPI.config.openImportAdapterDirectory(kind)
  if (!response.success) {
    ElMessage.error(response.message || '打开适配器目录失败')
  }
}

const openInstallDialog = () => {
  if (!caseStore.currentCaseId) {
    ElMessage.warning('请先进入一个案件，再验证适配器的真实入库链路')
    return
  }
  installVisible.value = true
}

const selectPackageFile = async () => {
  const selected = unwrapSelectedFile(await window.electronAPI.file.selectImportFile({
    title: '选择 JSON 适配包',
    filters: [{ name: 'JSON 适配包', extensions: ['json'] }],
  }))
  if (selected) {
    packagePath.value = selected
    validationReport.value = null
  }
}

const selectSampleFile = async () => {
  const selected = unwrapSelectedFile(await window.electronAPI.file.selectImportFile({
    title: '选择异常格式样本',
    filters: [
      { name: 'Excel / CSV', extensions: ['xlsx', 'xls', 'csv'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  }))
  if (selected) {
    sampleFilePath.value = selected
    validationReport.value = null
  }
}

const requestPayload = () => ({
  packagePath: packagePath.value,
  sampleFilePath: sampleFilePath.value,
  caseId: caseStore.currentCaseId!,
})

const validateAdapter = async () => {
  if (!canValidate.value) return
  validating.value = true
  validationReport.value = null
  try {
    const response = await window.electronAPI.config.validateImportAdapter(requestPayload())
    if (!response.success || !response.data) throw new Error(response.message || '验证失败')
    validationReport.value = response.data
  } catch (error: any) {
    ElMessage.error(error.message || '验证失败')
  } finally {
    validating.value = false
  }
}

const installAdapter = async () => {
  if (!validationReport.value?.valid) return
  installing.value = true
  try {
    const response = await window.electronAPI.config.installImportAdapter(requestPayload())
    if (!response.success) throw new Error(response.message || '安装失败')
    ElMessage.success('适配器和字段模板已安装')
    installVisible.value = false
    await loadAdapters()
  } catch (error: any) {
    ElMessage.error(error.message || '安装失败')
  } finally {
    installing.value = false
  }
}

const removeAdapter = async (adapter: ImportAdapterPackageInfo) => {
  if (adapter.source === 'system') return
  try {
    await ElMessageBox.confirm(`删除适配器“${adapter.name}”及其关联字段模板？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  const response = await window.electronAPI.config.removeImportAdapter(adapter.id)
  if (!response.success) {
    ElMessage.error(response.message || '删除失败')
    return
  }
  ElMessage.success('适配器已删除')
  await loadAdapters()
}

const resetInstallDialog = () => {
  packagePath.value = ''
  sampleFilePath.value = ''
  validationReport.value = null
}

const formatDateTime = (value?: string) => value ? new Date(value).toLocaleString('zh-CN') : '-'

const fieldLabel = (key: string) => {
  const field = getDataConfig().bank?.fields?.find((item: any) => item.key === key)
  return field?.label || key
}

const copyAiPrompt = async () => {
  const bankFields = getDataConfig().bank?.fields || []
  const standardFields = bankFields
    .map((field: any) => `${field.key}(${field.label}${field.required ? '，必填' : ''})`)
    .join('、')
  const requiredFields = bankFields
    .filter((field: any) => field.required)
    .map((field: any) => `${field.key}(${field.label})`)
    .join('、')
  const versionRules = guideSchemaVersion.value === 'v2'
    ? [
        '请仅输出一个符合 import-adapter/v2 的 JSON 对象，不要输出 Markdown，不要生成或引用任何脚本。',
        '用于跨 Sheet 字段补全、键值辅助表或多个交易 Sheet 合并。必须声明 transactionDataset、datasets、relations 和 enrichments。',
        'datasets.fields 的方向是“数据集规范字段 -> 原始表头别名数组”；templates.mappings 的方向是“数据集字段或补全字段 -> 系统标准字段 key”。',
        '关系只允许 text/account_number/card_number/id_card 精确标准化和 many_to_one，不允许使用姓名或摘要进行模糊关联。',
        '不要只处理必填字段。所有能映射到系统字段、语义明确且可通过精确唯一关系取得的字段都应补全；只有系统必填字段设置 required=true，仅提供可选补全值的数据集设置 required=false，可选字段或数据集缺失不得阻断导入。电话使用 phone 校验器。',
      ]
    : [
        '请仅输出一个符合 import-adapter/v1 的 JSON 对象，不要输出 Markdown，不要生成或引用任何脚本。',
        '用于一个独立交易 Sheet。适配器负责定位表头、提取同 Sheet 上下文、筛选交易行和关联字段模板。',
        'templates.mappings 的方向必须是“原始表头或上下文标签 -> 系统标准字段 key”。',
        `templates.mappings 必须覆盖样本中可取得的全部系统必填字段：${requiredFields}。不得用 defaults 虚构姓名、账号或卡号。若原始标签是“账号/卡号”等组合标签，还要映射规范标签“账号”和“卡号”，分别覆盖 account 与 card_number。`,
        '若交易数据后有空行或“机构名称/制表人/日期/操作员”等页脚，必须设置 stopAtFirstBlankAfterData=true 或准确的 footerStartHints，不能把页脚当成交易。',
        '除必填字段外，证件、电话、开户机构、账户状态等可明确映射的系统字段也应全部写入 mappings。',
        '若一个原始列同时包含两个系统字段，可在 templates.columnSplits 中声明 digits、chinese_boundary、delimiter 或 fixed_length 二分规则；不要把拆分结果写入表头检测规则。',
      ]
  const prompt = [
    ...versionRules,
    '若借贷方向使用 0/1、1/2 等银行专用编码，在 templates.debitCreditMappings 中将原始值映射为 inflow 或 outflow；未声明的值继续由系统自动判断。',
    `可用银行流水标准字段：${standardFields}`,
    '请根据我随后提供的脱敏表格结构，补全以下骨架：',
    adapterSkeleton.value,
  ].join('\n\n')
  await navigator.clipboard.writeText(prompt)
  ElMessage.success('AI 提示词已复制')
}

const copySampleAiPrompt = async () => {
  if (!sampleFilePath.value) return
  buildingAiPrompt.value = true
  try {
    const response = await window.electronAPI.config.buildImportAdapterAiPrompt({
      sampleFilePath: sampleFilePath.value,
    })
    if (!response.success || !response.data) throw new Error(response.message || '生成提示词失败')
    await navigator.clipboard.writeText(response.data.prompt)
    ElMessage.success('脱敏结构和适配要求已复制')
  } catch (error: any) {
    ElMessage.error(error.message || '生成提示词失败')
  } finally {
    buildingAiPrompt.value = false
  }
}

onMounted(() => {
  void loadAdapters()
})
</script>

<style scoped>
.import-adapter-manager {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--color-bg-primary, #fff);
}

.import-adapter-manager.is-embedded {
  height: 100%;
  border: 1px solid var(--color-border, #e4e7ed);
  border-radius: 6px;
  box-shadow: var(--shadow-sm, 0 1px 2px rgb(0 0 0 / 5%));
}

.adapter-manager-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  min-height: 68px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--color-border, #e4e7ed);
}

.adapter-manager-header > div,
.adapter-manager-actions,
.adapter-name-cell {
  display: flex;
  align-items: center;
}

.adapter-manager-header h2 {
  margin: 0;
  color: var(--color-text-primary, #303133);
  font-size: 18px;
}

.adapter-count {
  margin-left: 10px;
  color: var(--color-text-secondary, #909399);
  font-size: 12px;
}

.adapter-manager-actions {
  gap: 8px;
}

.adapter-table {
  flex: 1;
  min-height: 0;
}

.adapter-name-cell {
  align-items: flex-start;
  flex-direction: column;
  gap: 3px;
}

.adapter-name-cell span {
  color: var(--color-text-secondary, #909399);
  font-family: Consolas, monospace;
  font-size: 11px;
}

.adapter-file-selectors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.adapter-file-selectors label {
  display: grid;
  gap: 7px;
  color: var(--color-text-regular, #606266);
  font-size: 13px;
}

.adapter-validation-alert,
.adapter-validation-summary,
.adapter-preview-section,
.adapter-message-list {
  margin-top: 16px;
}

.adapter-guide-version {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}

.adapter-message-list {
  padding: 10px 12px;
  border-left: 3px solid;
  font-size: 12px;
  line-height: 1.7;
}

.adapter-message-list.is-error {
  color: #b42318;
  background: #fef3f2;
  border-color: #f04438;
}

.adapter-message-list.is-warning {
  color: #805b10;
  background: #fffaeb;
  border-color: #f79009;
}

.adapter-preview-heading {
  margin-bottom: 8px;
  color: var(--color-text-primary, #303133);
  font-size: 14px;
  font-weight: 600;
}

.adapter-guide-code {
  max-height: 480px;
  padding: 14px;
  margin: 16px 0 0;
  overflow: auto;
  color: #d6e4ff;
  font: 12px/1.55 Consolas, monospace;
  white-space: pre-wrap;
  background: #20262e;
  border-radius: 4px;
}

@media (max-width: 900px) {
  .adapter-manager-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }

  .adapter-manager-actions {
    flex-wrap: wrap;
  }

  .adapter-file-selectors {
    grid-template-columns: 1fr;
  }
}
</style>
