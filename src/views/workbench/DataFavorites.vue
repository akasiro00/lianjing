<template>
  <div class="data-favorites-page">
    <header class="data-favorites-header">
      <div>
        <h2>数据收藏</h2>
        <p>已收藏的银行流水</p>
      </div>
      <div class="data-favorites-actions">
        <el-button :icon="Refresh" :loading="loading" @click="fetchFavorites">刷新</el-button>
      </div>
    </header>

    <VirtualDataTable
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :data="rows"
      :columns="columns"
      :total="total"
      :loading="loading"
      server-pagination
      table-name="bank"
      :mark-case-id="caseId"
      search-placeholder="搜索批注、户名、账号、对方或摘要"
      :search-value="searchKeyword"
      @search="handleSearch"
      @selection-change="handleSelectionChange"
      @sort-change="handleSortChange"
    >
      <template #toolbar-actions>
        <el-tag v-if="selectedRows.length > 0" size="small" type="info">
          已选 {{ selectedRows.length }}
        </el-tag>
        <el-button
          size="small"
          :icon="EditPen"
          :disabled="selectedRows.length !== 1"
          @click="handleEditComment"
        >
          编辑批注
        </el-button>
        <el-button
          size="small"
          type="danger"
          plain
          :icon="Delete"
          :disabled="selectedRows.length === 0"
          @click="handleRemoveFavorites"
        >
          取消收藏
        </el-button>
      </template>
    </VirtualDataTable>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, EditPen, Refresh } from '@element-plus/icons-vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import { getSingleQueryValue } from '@/utils/routeQuery'
import { notifyFavoritesChanged } from '@/composables/useDataFavorites'

const route = useRoute()
const caseId = computed(() => getSingleQueryValue(route.query.caseId) || '')

const rows = ref<any[]>([])
const selectedRows = ref<any[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(50)
const searchKeyword = ref('')
const loading = ref(false)
const sortProp = ref('favorite_updated_at')
const sortOrder = ref('descending')

const columns = [
  { key: 'favorite_comment', label: '批注', minWidth: 180 },
  { key: 'favorite_updated_at', label: '收藏时间', minWidth: 170, sortable: true },
  { key: 'account_name', label: '本方户名', minWidth: 130 },
  { key: 'account', label: '账号', minWidth: 180 },
  { key: 'card_number', label: '卡号', minWidth: 180 },
  { key: 'transaction_time', label: '交易时间', minWidth: 170, sortable: true },
  { key: 'debit_credit_flag', label: '借贷方向', minWidth: 90 },
  { key: 'amount', label: '交易金额', minWidth: 120, sortable: true },
  { key: 'balance', label: '账户余额', minWidth: 120, sortable: true },
  { key: 'opponent_name', label: '对方户名', minWidth: 140 },
  { key: 'opponent_account', label: '对方账号', minWidth: 180 },
  { key: 'summary', label: '摘要', minWidth: 180 },
]

const favoriteOrderBy = computed(() => {
  return sortProp.value === 'favorite_created_at' ? 'created_at' : 'updated_at'
})

const favoriteOrderDir = computed(() => {
  return sortOrder.value === 'ascending' ? 'asc' : 'desc'
})

const fetchFavorites = async () => {
  if (!caseId.value) {
    rows.value = []
    total.value = 0
    return
  }

  loading.value = true
  try {
    const response = await window.electronAPI.favorite.list({
      caseId: caseId.value,
      targetTable: 'bank',
      page: currentPage.value,
      pageSize: pageSize.value,
      search: searchKeyword.value,
      orderBy: favoriteOrderBy.value,
      orderDir: favoriteOrderDir.value,
    })

    if (!response?.success || !response.data) {
      throw new Error(response?.message || '加载收藏数据失败')
    }

    rows.value = response.data.data || []
    total.value = Number(response.data.total || 0)
    selectedRows.value = []
  } catch (error: any) {
    ElMessage.error(error?.message || '加载收藏数据失败')
    rows.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

const handleSearch = (keyword: string) => {
  searchKeyword.value = String(keyword || '').trim()
  currentPage.value = 1
  void fetchFavorites()
}

const handleSelectionChange = (selection: any[]) => {
  selectedRows.value = Array.isArray(selection) ? selection : []
}

const handleSortChange = ({ prop, order }: { prop: string; order: string }) => {
  sortProp.value = prop || 'favorite_updated_at'
  sortOrder.value = order || 'descending'
  currentPage.value = 1
  void fetchFavorites()
}

const handleEditComment = async () => {
  const row = selectedRows.value[0]
  if (!row || !caseId.value) return

  try {
    const { value } = await ElMessageBox.prompt('请输入新的批注内容', '编辑批注', {
      inputType: 'textarea',
      inputValue: row.favorite_comment || '',
      confirmButtonText: '保存',
      cancelButtonText: '取消',
    })
    const response = await window.electronAPI.favorite.updateComment({
      caseId: caseId.value,
      targetTable: 'bank',
      targetId: row.target_id || row.id,
      comment: value,
    })
    if (!response?.success) throw new Error(response?.message || '保存批注失败')
    notifyFavoritesChanged(caseId.value, 'bank')
    ElMessage.success('批注已更新')
    await fetchFavorites()
  } catch (error: any) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error?.message || '保存批注失败')
  }
}

const handleRemoveFavorites = async () => {
  if (selectedRows.value.length === 0 || !caseId.value) return

  try {
    await ElMessageBox.confirm(`确定取消收藏 ${selectedRows.value.length} 条流水吗？`, '取消收藏', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
    const targetIds = selectedRows.value.map(row => row.target_id || row.id).filter(Boolean)
    const response = await window.electronAPI.favorite.remove({
      caseId: caseId.value,
      targetTable: 'bank',
      targetIds,
    })
    if (!response?.success) throw new Error(response?.message || '取消收藏失败')
    notifyFavoritesChanged(caseId.value, 'bank')
    ElMessage.success(`已取消收藏 ${response.data || 0} 条`)
    await fetchFavorites()
  } catch (error: any) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error?.message || '取消收藏失败')
  }
}

watch(currentPage, () => {
  void fetchFavorites()
})

watch(pageSize, () => {
  if (currentPage.value !== 1) {
    currentPage.value = 1
    return
  }
  void fetchFavorites()
})

watch(caseId, () => {
  currentPage.value = 1
  void fetchFavorites()
})

onMounted(fetchFavorites)
</script>

<style scoped>
.data-favorites-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 16px;
  background: #f5f7fb;
}

.data-favorites-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
}

.data-favorites-header h2 {
  margin: 0;
  color: #1f2937;
  font-size: 18px;
  line-height: 24px;
}

.data-favorites-header p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 13px;
}

.data-favorites-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
