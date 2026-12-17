<template>
  <div class="password-settings-page">
    <div class="page-header">
      <div>
        <h2 class="page-title">文档密码管理</h2>
        <p class="page-desc">
          预设银行流水等加密 Excel（.xlsx / .xls）的打开密码。导入时将按命中频率自动尝试解密，所有案件全局共享。
        </p>
      </div>
      <div class="header-actions">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索备注名称..."
          clearable
          style="width: 220px"
          :prefix-icon="Search"
        />
        <el-button :icon="Refresh" @click="loadPasswords" :loading="loading">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreateDialog">新增密码</el-button>
      </div>
    </div>

    <el-card shadow="never" class="table-card">
      <el-table
        :data="filteredPasswords"
        v-loading="loading"
        stripe
        style="width: 100%"
        empty-text="暂无预设密码，点击右上角「新增密码」添加常用银行流水密码"
      >
        <el-table-column prop="name" label="备注名称" min-width="200" show-overflow-tooltip />

        <el-table-column label="文档密码" min-width="220">
          <template #default="{ row }">
            <div class="password-cell">
              <span class="password-text">
                {{ revealedIds.has(row.id) ? row.password : '••••••••' }}
              </span>
              <el-button
                link
                type="primary"
                size="small"
                @click="toggleReveal(row.id)"
              >
                <el-icon><Hide v-if="revealedIds.has(row.id)" /><View v-else /></el-icon>
              </el-button>
              <el-button
                link
                type="info"
                size="small"
                @click="copyPassword(row.password)"
                title="复制密码"
              >
                <el-icon><CopyDocument /></el-icon>
              </el-button>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="match_count" label="命中次数" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.match_count > 0 ? 'success' : 'info'" size="small">
              {{ row.match_count || 0 }} 次
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="last_used_at" label="最近命中时间" width="180">
          <template #default="{ row }">
            <span class="time-text">{{ row.last_used_at || '尚未使用' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="150" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑预设密码' : '新增预设密码'"
      width="440px"
      :close-on-click-modal="false"
      @closed="resetForm"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="88px"
        @submit.prevent="handleSubmit"
      >
        <el-form-item label="备注名称" prop="name">
          <el-input
            v-model="form.name"
            placeholder="例如：工商银行网银默认密码"
            maxlength="80"
            clearable
          />
        </el-form-item>
        <el-form-item label="文档密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="请输入 Excel 打开密码"
            maxlength="255"
            @keyup.enter="handleSubmit"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { CopyDocument, Hide, Plus, Refresh, Search, View } from '@element-plus/icons-vue'

interface DocumentPasswordItem {
  id: number
  name: string
  password: string
  match_count: number
  last_used_at: string | null
  created_at: string
  updated_at: string
}

const loading = ref(false)
const submitting = ref(false)
const searchKeyword = ref('')
const passwords = ref<DocumentPasswordItem[]>([])
const revealedIds = reactive(new Set<number>())

const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const form = reactive({
  name: '',
  password: '',
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入备注名称', trigger: 'blur' }],
  password: [{ required: true, message: '请输入文档密码', trigger: 'blur' }],
}

const filteredPasswords = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return passwords.value
  return passwords.value.filter((item) => item.name.toLowerCase().includes(kw))
})

const loadPasswords = async () => {
  loading.value = true
  try {
    const res = await (window as any).electronAPI.config.listDocumentPasswords()
    if (res?.success) {
      passwords.value = res.data || []
    } else {
      ElMessage.error(res?.error || '加载密码列表失败')
    }
  } catch (error: any) {
    ElMessage.error(error?.message || '加载密码列表失败')
  } finally {
    loading.value = false
  }
}

const toggleReveal = (id: number) => {
  if (revealedIds.has(id)) {
    revealedIds.delete(id)
  } else {
    revealedIds.add(id)
  }
}

const copyPassword = async (password: string) => {
  try {
    await navigator.clipboard.writeText(password)
    ElMessage.success('密码已复制')
  } catch {
    ElMessage.warning('复制失败，请手动查看复制')
  }
}

const openCreateDialog = () => {
  editingId.value = null
  form.name = ''
  form.password = ''
  dialogVisible.value = true
}

const openEditDialog = (row: DocumentPasswordItem) => {
  editingId.value = row.id
  form.name = row.name
  form.password = row.password
  dialogVisible.value = true
}

const resetForm = () => {
  editingId.value = null
  form.name = ''
  form.password = ''
  formRef.value?.clearValidate()
}

const handleSubmit = async () => {
  if (!formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    const api = (window as any).electronAPI.config
    const res = editingId.value
      ? await api.updateDocumentPassword({
          id: editingId.value,
          name: form.name.trim(),
          password: form.password,
        })
      : await api.createDocumentPassword({
          name: form.name.trim(),
          password: form.password,
        })

    if (res?.success) {
      ElMessage.success(editingId.value ? '密码已更新' : '密码已添加')
      dialogVisible.value = false
      await loadPasswords()
    } else {
      ElMessage.error(res?.error || '保存失败')
    }
  } catch (error: any) {
    ElMessage.error(error?.message || '保存失败')
  } finally {
    submitting.value = false
  }
}

const handleDelete = async (row: DocumentPasswordItem) => {
  try {
    await ElMessageBox.confirm(
      `确定删除预设密码「${row.name}」吗？删除后该密码将不再参与自动解密。`,
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
      },
    )
    const res = await (window as any).electronAPI.config.deleteDocumentPassword(row.id)
    if (res?.success) {
      revealedIds.delete(row.id)
      ElMessage.success('已删除')
      await loadPasswords()
    } else {
      ElMessage.error(res?.error || '删除失败')
    }
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error(error?.message || '删除失败')
    }
  }
}

onMounted(() => {
  loadPasswords()
})
</script>

<style scoped>
.password-settings-page {
  padding: 20px 24px;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.page-title {
  margin: 0 0 6px;
  font-size: 18px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.page-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.table-card {
  flex: 1;
  min-height: 0;
}

.password-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.password-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  letter-spacing: 0.5px;
}

.time-text {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
