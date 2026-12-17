<template>
  <div v-if="rows.length > 0" class="business-summary-shell" v-loading="loading">
    <div class="business-summary-table-wrap">
      <table class="business-summary-table">
        <thead>
          <tr>
            <th class="select-col">
              <input
                type="checkbox"
                :checked="allSelected"
                :indeterminate.prop="selectionIndeterminate"
                title="全选统计行"
                @change="$emit('toggle-all', $event)"
              />
            </th>
            <th class="index-col">序号</th>
            <th class="name-col sortable-head" @click="$emit('sort', 'sortValue')">
              <span>{{ displayLabel }}</span>
              <span class="sort-mark">{{ getSortMark('sortValue') }}</span>
            </th>
            <th class="sortable-head" @click="$emit('sort', 'totalCount')">
              <span>总交易次数</span>
              <span class="sort-mark">{{ getSortMark('totalCount') }}</span>
            </th>
            <th class="sortable-head" @click="$emit('sort', 'totalAmount')">
              <span>总交易金额</span>
              <span class="sort-mark">{{ getSortMark('totalAmount') }}</span>
            </th>
            <th class="income-head sortable-head" @click="$emit('sort', 'inCount')">
              <span>转入次数</span>
              <span class="sort-mark">{{ getSortMark('inCount') }}</span>
            </th>
            <th class="income-head sortable-head" @click="$emit('sort', 'inAmount')">
              <span>转入金额</span>
              <span class="sort-mark">{{ getSortMark('inAmount') }}</span>
            </th>
            <th class="expense-head sortable-head" @click="$emit('sort', 'outCount')">
              <span>转出次数</span>
              <span class="sort-mark">{{ getSortMark('outCount') }}</span>
            </th>
            <th class="expense-head sortable-head" @click="$emit('sort', 'outAmount')">
              <span>转出金额</span>
              <span class="sort-mark">{{ getSortMark('outAmount') }}</span>
            </th>
            <th class="sortable-head" @click="$emit('sort', 'netInAmount')">
              <span>净转入金额</span>
              <span class="sort-mark">{{ getSortMark('netInAmount') }}</span>
            </th>
            <th class="time-col sortable-head" @click="$emit('sort', 'firstTransactionTime')">
              <span>首次交易时间</span>
              <span class="sort-mark">{{ getSortMark('firstTransactionTime') }}</span>
            </th>
            <th class="time-col sortable-head" @click="$emit('sort', 'lastTransactionTime')">
              <span>末次交易时间</span>
              <span class="sort-mark">{{ getSortMark('lastTransactionTime') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, index) in rows"
            :key="row.id"
            :class="{ selected: isRowSelected(row) }"
            @mousedown="$emit('row-mousedown', row, $event)"
            @mouseenter="$emit('row-mouseenter', row)"
            @click="$emit('row-click', row, $event)"
          >
            <td class="select-col">
              <input
                type="checkbox"
                :checked="isRowSelected(row)"
                title="选择此统计行"
                @mousedown.stop
                @click.stop
                @change="$emit('toggle-row', row, $event)"
              />
            </td>
            <td class="index-col">{{ rowOffset + index + 1 }}</td>
            <td class="name-col" :title="row.groupLabel">{{ row.groupLabel }}</td>
            <td>{{ formatInteger(row.totalCount) }}</td>
            <td>{{ formatAmount(row.totalAmount) }}</td>
            <td class="income-cell">{{ formatInteger(row.inCount) }}</td>
            <td class="income-cell">{{ formatAmount(row.inAmount) }}</td>
            <td class="expense-cell">{{ formatInteger(row.outCount) }}</td>
            <td class="expense-cell">{{ formatAmount(row.outAmount) }}</td>
            <td :class="{ 'negative-cell': row.netInAmount < 0, 'income-cell': row.netInAmount > 0 }">
              {{ formatAmount(row.netInAmount) }}
            </td>
            <td class="time-col">{{ row.firstTransactionTime || '-' }}</td>
            <td class="time-col">{{ row.lastTransactionTime || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="summary-pagination">
      <el-pagination
        size="small"
        :current-page="currentPage"
        :page-size="pageSize"
        :page-sizes="pageSizes"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        @update:current-page="$emit('update:currentPage', $event)"
        @update:page-size="$emit('update:pageSize', $event)"
      />
    </div>
  </div>
  <el-empty
    v-else
    :description="loading ? '正在生成统计结果' : '暂无统计结果'"
    :image-size="90"
  />
</template>

<script setup lang="ts">
import { formatAmount, formatInteger, type SummaryRow } from '../utils/bankPivotUtils'

withDefaults(defineProps<{
  rows: SummaryRow[]
  total: number
  rowOffset: number
  currentPage: number
  pageSize: number
  pageSizes?: number[]
  displayLabel: string
  loading: boolean
  allSelected: boolean
  selectionIndeterminate: boolean
  isRowSelected: (row: SummaryRow) => boolean
  getSortMark: (key: keyof SummaryRow) => string
}>(), {
  pageSizes: () => [50, 100, 200, 500]
})

defineEmits<{
  'update:currentPage': [page: number]
  'update:pageSize': [pageSize: number]
  sort: [key: keyof SummaryRow]
  'toggle-all': [event: Event]
  'toggle-row': [row: SummaryRow, event: Event]
  'row-mousedown': [row: SummaryRow, event: MouseEvent]
  'row-mouseenter': [row: SummaryRow]
  'row-click': [row: SummaryRow, event: MouseEvent]
}>()
</script>
