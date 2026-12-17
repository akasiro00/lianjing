import { computed, ref, watch, type Ref } from 'vue'

export function usePagedResultRows<T>(rows: Ref<T[]>, defaultPageSize = 50) {
  const currentPage = ref(1)
  const pageSize = ref(defaultPageSize)

  const pagedRows = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value
    return rows.value.slice(start, start + pageSize.value)
  })

  watch(rows, () => {
    currentPage.value = 1
  })

  return {
    currentPage,
    pageSize,
    pagedRows,
  }
}
