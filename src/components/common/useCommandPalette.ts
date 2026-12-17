import { computed, nextTick, ref, unref, type ComputedRef, type Ref } from 'vue'

export interface CommandItem {
  title: string
  subtitle?: string
  icon?: any
  shortcut?: string
  action: () => void
  keywords?: string[]
}

type CommandItemSource = CommandItem[] | Ref<CommandItem[]> | ComputedRef<CommandItem[]>

interface UseCommandPaletteOptions {
  items: CommandItemSource
  inputRef?: Ref<{ focus?: () => void } | undefined>
  limit?: number
}

const matchesCommandQuery = (item: CommandItem, query: string) => {
  const normalizedQuery = query.toLowerCase()

  return item.title.toLowerCase().includes(normalizedQuery)
    || item.subtitle?.toLowerCase().includes(normalizedQuery)
    || item.keywords?.some(keyword => keyword.toLowerCase().includes(normalizedQuery))
}

export const filterCommandItems = (
  items: CommandItem[],
  query: string,
  limit = 10
) => {
  const normalizedQuery = query.trim()
  const source = normalizedQuery
    ? items.filter(item => matchesCommandQuery(item, normalizedQuery))
    : items

  return source.slice(0, limit)
}

export function useCommandPalette({
  items,
  inputRef,
  limit = 10
}: UseCommandPaletteOptions) {
  const visible = ref(false)
  const query = ref('')
  const activeIndex = ref(0)
  const allItems = computed(() => unref(items))

  const filteredItems = computed(() => filterCommandItems(allItems.value, query.value, limit))

  const open = () => {
    visible.value = true
    query.value = ''
    activeIndex.value = 0
    nextTick(() => {
      inputRef?.value?.focus?.()
    })
  }

  const close = () => {
    visible.value = false
  }

  const toggle = () => {
    if (visible.value) {
      close()
      return
    }

    open()
  }

  const setActiveIndex = (index: number) => {
    activeIndex.value = index
  }

  const navigate = (step: number) => {
    const length = filteredItems.value.length
    if (length === 0) return

    activeIndex.value = (activeIndex.value + step + length) % length
  }

  const selectItem = (item: CommandItem | undefined) => {
    if (!item) return

    item.action()
    close()
  }

  const execute = () => {
    selectItem(filteredItems.value[activeIndex.value])
  }

  const handleInput = () => {
    activeIndex.value = 0
  }

  return {
    visible,
    query,
    activeIndex,
    allItems,
    filteredItems,
    open,
    close,
    toggle,
    navigate,
    execute,
    selectItem,
    setActiveIndex,
    handleInput
  }
}
