<template>
  <el-dialog
    v-model="visible"
    title="全局搜索"
    width="600px"
    :close-on-click-modal="true"
    :show-close="false"
    class="global-search-dialog"
    @opened="focusInput"
  >
    <div class="search-container">
      <el-input
        ref="searchInputRef"
        v-model="searchQuery"
        placeholder="搜索 姓名 / 身份证 / 交易摘要 / 通话号码..."
        :prefix-icon="Search"
        clearable
        size="large"
        @keyup.enter="performSearch"
        @input="handleInput"
      />
    </div>

    <div class="search-results" v-loading="loading">
      <div v-if="!loading && results.length === 0 && searchQuery" class="empty-result">
        <el-empty description="未找到匹配项" :image-size="80" />
      </div>

      <div v-else class="result-list">
        <div
          v-for="item in results"
          :key="`${item.type}-${item.id}`"
          class="result-item"
          @click="handleSelect(item)"
        >
          <div class="result-icon">
            <span v-if="item.type === 'profile'">👤</span>
            <span v-else-if="item.type === 'bank'">💳</span>
            <span v-else-if="item.type === 'call'">☎</span>
            <span v-else>📄</span>
          </div>
          <div class="result-content">
            <div class="result-title">
              <span class="main-title">{{ item.title }}</span>
              <el-tag
                v-if="item.match_preview"
                size="small"
                type="info"
                effect="plain"
                class="preview-tag"
              >
                {{ item.match_preview }}
              </el-tag>
            </div>
            <div class="result-subtitle">{{ item.subtitle }}</div>
          </div>
          <div class="result-action">Go</div>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
import { inject } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { useGlobalSearch } from './common/useGlobalSearch'

const emit = defineEmits(['select'])
const currentCaseId = inject('currentCaseId')

const {
  visible,
  searchQuery,
  results,
  loading,
  searchInputRef,
  open,
  close,
  focusInput,
  performSearch,
  handleInput
} = useGlobalSearch({ currentCaseId })

const handleSelect = (item) => {
  emit('select', item)
  close()
}

defineExpose({ open })
</script>
