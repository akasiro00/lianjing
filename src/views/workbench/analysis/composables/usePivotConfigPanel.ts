import { computed, ref } from 'vue'
import type {
  AggregationType,
  FieldInfo,
  FieldRole,
  PivotConfig,
  PivotValueField
} from '@/types/pivot'
import { getFieldLabel as getGlobalLabel } from '@/utils/fields'

export type PivotConfigDragSource = FieldRole | 'available'

export type PivotConfigPanelEmit = {
  (event: 'add-field', field: string, area: FieldRole): void
  (event: 'remove-field', field: string, area: FieldRole, index?: number): void
  (event: 'update-value', field: string, updates: Partial<PivotValueField>, index?: number): void
}

type PivotConfigPanelProps = {
  config: PivotConfig
  availableFields: FieldInfo[]
}

const pivotAreas: FieldRole[] = ['row', 'column', 'value', 'filter']

const isPivotArea = (area?: string): area is FieldRole => {
  return Boolean(area && pivotAreas.includes(area as FieldRole))
}

export function usePivotConfigPanel(props: PivotConfigPanelProps, emit: PivotConfigPanelEmit) {
  const searchQuery = ref('')

  const formattedFields = computed(() => {
    return props.availableFields.map((field) => {
      const globalLabel = getGlobalLabel(props.config.dataType, field.field)
      return {
        ...field,
        label: globalLabel && globalLabel !== field.field ? globalLabel : field.label || field.field
      }
    })
  })

  const filteredFields = computed(() => {
    if (!searchQuery.value) return formattedFields.value

    const keyword = searchQuery.value.toLowerCase()
    return formattedFields.value.filter((field) => {
      return field.label.toLowerCase().includes(keyword) || field.field.toLowerCase().includes(keyword)
    })
  })

  const usedFields = computed(() => {
    const fields = new Set<string>()
    props.config.rowFields.forEach((field) => fields.add(field))
    props.config.columnFields.forEach((field) => fields.add(field))
    props.config.valueFields.forEach((field) => fields.add(field.field))
    props.config.filterFields.forEach((field) => fields.add(field.field))
    return fields
  })

  const isFieldInUse = (field: string) => usedFields.value.has(field)

  const onToggleField = (field: string, checked: boolean) => {
    if (checked) {
      const fieldInfo = props.availableFields.find((item) => item.field === field)
      emit('add-field', field, fieldInfo?.type === 'number' ? 'value' : 'row')
      return
    }

    pivotAreas.forEach((area) => emit('remove-field', field, area))
  }

  const onDragStart = (
    event: DragEvent,
    field: string,
    area: PivotConfigDragSource,
    index?: number
  ) => {
    if (!event.dataTransfer) return

    event.dataTransfer.setData('field', field)
    event.dataTransfer.setData('sourceArea', area)
    if (typeof index === 'number') {
      event.dataTransfer.setData('sourceIndex', index.toString())
    }
    event.dataTransfer.effectAllowed = 'move'
  }

  const onDrop = (event: DragEvent, targetArea: FieldRole) => {
    const field = event.dataTransfer?.getData('field')
    const sourceArea = event.dataTransfer?.getData('sourceArea')
    const sourceIndexStr = event.dataTransfer?.getData('sourceIndex')
    if (!field) return

    if (isPivotArea(sourceArea) && sourceArea !== targetArea) {
      const sourceIndex = sourceIndexStr ? Number.parseInt(sourceIndexStr, 10) : undefined
      emit('remove-field', field, sourceArea, sourceIndex)
    }
    emit('add-field', field, targetArea)
  }

  const removeField = (field: string, area: FieldRole, index?: number) => {
    emit('remove-field', field, area, index)
  }

  const updateValueField = (field: string, updates: Partial<PivotValueField>, index?: number) => {
    emit('update-value', field, updates, index)
  }

  const getFieldLabel = (field: string) => {
    const globalLabel = getGlobalLabel(props.config.dataType, field)
    if (globalLabel && globalLabel !== field) return globalLabel

    const fieldInfo = props.availableFields.find((item) => item.field === field)
    return fieldInfo?.label || field
  }

  const getAggLabel = (aggregation: AggregationType | undefined) => {
    const labels: Partial<Record<AggregationType, string>> = {
      SUM: '求和项',
      COUNT: '计数项',
      AVG: '平均值',
      MAX: '最大值',
      MIN: '最小值'
    }
    return aggregation ? labels[aggregation] || '' : ''
  }

  return {
    searchQuery,
    filteredFields,
    usedFields,
    isFieldInUse,
    onToggleField,
    onDragStart,
    onDrop,
    removeField,
    updateValueField,
    getFieldLabel,
    getAggLabel
  }
}
