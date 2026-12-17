import type { ExtractPropTypes, PropType } from 'vue'
import type { ColumnDef } from '@/composables/useColumnResize'

export const virtualDataTableProps = {
  columns: {
    type: Array as PropType<ColumnDef[]>,
    required: true,
  },
  data: {
    type: Array as PropType<any[]>,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  total: {
    type: Number,
    default: 0,
  },
  currentPage: {
    type: Number,
    default: 1,
  },
  pageSize: {
    type: Number,
    default: 50,
  },
  pageSizes: {
    type: Array as PropType<number[]>,
    default: () => [50, 100, 200, 500, 1000],
  },
  serverPagination: {
    type: Boolean,
    default: false,
  },
  showSearch: {
    type: Boolean,
    default: true,
  },
  searchPlaceholder: {
    type: String,
    default: '请输入关键字',
  },
  searchValue: {
    type: String,
    default: '',
  },
  showSelection: {
    type: Boolean,
    default: true,
  },
  selectAllFiltered: {
    type: Boolean,
    default: false,
  },
  showIndex: {
    type: Boolean,
    default: true,
  },
  enableColumnSettings: {
    type: Boolean,
    default: true,
  },
  showExport: {
    type: Boolean,
    default: false,
  },
  exportOptions: {
    type: Object as PropType<Record<string, any>>,
    default: () => ({}),
  },
  enableMarking: {
    type: Boolean,
    default: true,
  },
  enableFavorites: {
    type: Boolean,
    default: true,
  },
  tableName: {
    type: String,
    default: '',
  },
  markCaseId: {
    type: [String, Number] as PropType<string | number>,
    default: '',
  },
  favoriteCaseId: {
    type: [String, Number] as PropType<string | number>,
    default: '',
  },
  highlightId: {
    type: [String, Number] as PropType<string | number>,
    default: '',
  },
} as const

const virtualDataTableEmitNames = [
  'update:currentPage',
  'update:pageSize',
  'update:columns',
  'search',
  'selection-change',
  'select-all-filtered',
  'sort-change',
  'row-contextmenu',
  'context-command',
] as const

export const virtualDataTableEmits = [...virtualDataTableEmitNames]

export type VirtualDataTableProps = ExtractPropTypes<typeof virtualDataTableProps>

export type VirtualDataTableEmit = (
  event: typeof virtualDataTableEmitNames[number],
  ...args: any[]
) => void
