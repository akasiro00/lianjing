<template>
  <el-dialog
    :model-value="visible"
    title="输入文档打开密码"
    width="480px"
    :close-on-click-modal="false"
    @update:model-value="handleClose"
  >
    <div class="prompt-body">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="prompt-alert"
        :title="`以下 ${files.length} 个加密文档未能匹配到预设密码，输入后将自动尝试应用到所有待解密文件`"
      />

      <div class="locked-file-list">
        <div v-for="file in files" :key="file.filePath" class="locked-file-item">
          <el-icon class="lock-icon"><Lock /></el-icon>
          <span class="file-name" :title="file.filePath">{{ file.fileName }}</span>
        </div>
      </div>

      <el-form label-position="top" @submit.prevent="handleSubmit">
        <el-form-item label="文档密码" :error="errorMessage">
          <el-input
            ref="passwordInputRef"
            v-model="password"
            type="password"
            show-password
            placeholder="请输入 Excel 打开密码"
            :disabled="loading"
            @keyup.enter="handleSubmit"
          />
        </el-form-item>

        <el-form-item class="save-checkbox-item">
          <el-checkbox v-model="saveToVault" :disabled="loading">
            保存到密码管理（后续同类加密文档将自动匹配解密）
          </el-checkbox>
        </el-form-item>

        <el-form-item v-if="saveToVault" label="密码备注名称">
          <el-input
            v-model="passwordName"
            placeholder="例如：工商银行对公流水默认密码（选填）"
            maxlength="80"
            clearable
            :disabled="loading"
            @keyup.enter="handleSubmit"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button :disabled="loading" @click="handleClose">跳过剩余文件</el-button>
      <el-button
        type="primary"
        :loading="loading"
        :disabled="!password"
        @click="handleSubmit"
      >
        解密并读取
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Lock } from '@element-plus/icons-vue'

export interface LockedFileItem {
  filePath: string
  fileName: string
}

const props = defineProps<{
  visible: boolean
  files: LockedFileItem[]
  loading?: boolean
  errorMessage?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submit', payload: { password: string; saveToVault: boolean; passwordName: string }): void
}>()

const password = ref('')
const saveToVault = ref(true)
const passwordName = ref('')
const passwordInputRef = ref<any>(null)

watch(
  () => props.visible,
  async (val) => {
    if (val) {
      password.value = ''
      saveToVault.value = true
      passwordName.value = ''
      await nextTick()
      passwordInputRef.value?.focus?.()
    }
  },
)

watch(
  () => props.files.length,
  async (newLen, oldLen) => {
    // 批量解密部分成功后清空密码框，方便用户输入下一批不同密码
    if (props.visible && newLen > 0 && newLen < oldLen) {
      password.value = ''
      passwordName.value = ''
      await nextTick()
      passwordInputRef.value?.focus?.()
    }
  },
)

const handleClose = () => {
  if (props.loading) return
  emit('close')
}

const handleSubmit = () => {
  if (props.loading || !password.value) return
  emit('submit', {
    password: password.value,
    saveToVault: saveToVault.value,
    passwordName: passwordName.value.trim(),
  })
}
</script>

<style scoped>
.prompt-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.prompt-alert {
  margin-bottom: 2px;
}

.locked-file-list {
  max-height: 132px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px 10px;
  background-color: var(--el-fill-color-lighter);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.locked-file-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.lock-icon {
  color: var(--el-color-warning);
  flex-shrink: 0;
}

.file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.save-checkbox-item {
  margin-bottom: 8px;
}
</style>
