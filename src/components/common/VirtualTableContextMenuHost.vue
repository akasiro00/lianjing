<template>
  <TableContextMenu
    :visible="visible"
    :x="x"
    :y="y"
    :current-color="currentColor"
    :enable-marking="enableMarking"
    :show-bank-actions="showBankActions"
    :has-cell="hasCell"
    @mark="$emit('mark', $event)"
    @command="$emit('command', $event)"
    @close="$emit('close')"
  >
    <template #custom>
      <slot
        name="custom"
        :row="row"
        :cell="cell"
        :selected-rows="selectedRows"
        :close="close"
      />
    </template>
  </TableContextMenu>
</template>

<script setup lang="ts">
import TableContextMenu from '@/components/common/TableContextMenu.vue'

defineProps<{
  visible: boolean
  x: number
  y: number
  currentColor?: string
  enableMarking: boolean
  showBankActions: boolean
  hasCell: boolean
  row: any
  cell: Record<string, any>
  selectedRows: any[]
}>()

const emit = defineEmits<{
  mark: [color: string]
  command: [command: string]
  close: []
}>()

const close = () => emit('close')
</script>

