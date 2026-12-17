<template>
  <el-dialog
    v-model="visible"
    :title="`往来详情 ${identity}`"
    width="80%"
    top="5vh"
    destroy-on-close
    append-to-body
  >
    <el-tabs v-model="activeTab">
      <el-tab-pane label="通话记录" name="call">
        <div class="relationship-detail-modal-pane">
          <VirtualDataTable
            v-model:current-page="call.page.value"
            v-model:page-size="call.pageSize.value"
            :data="call.data.value"
            :columns="relationshipCallColumns"
            :total="call.total.value"
            :loading="call.loading.value"
            :show-search="false"
            show-export
            :export-options="call.exportOptions.value"
            table-name="call"
            :mark-case-id="caseId"
            @update:current-page="call.fetchData"
            @update:page-size="call.fetchData"
            @sort-change="call.handleSortChange"
          />
        </div>
      </el-tab-pane>

      <el-tab-pane label="资金往来" name="bank">
        <div class="relationship-detail-modal-pane">
          <VirtualDataTable
            v-model:current-page="bank.page.value"
            v-model:page-size="bank.pageSize.value"
            :data="bank.data.value"
            :columns="relationshipBankColumns"
            :total="bank.total.value"
            :loading="bank.loading.value"
            :show-search="false"
            show-export
            :export-options="bank.exportOptions.value"
            table-name="bank"
            :mark-case-id="caseId"
            @update:current-page="bank.fetchData"
            @update:page-size="bank.fetchData"
            @sort-change="bank.handleSortChange"
          />
        </div>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import {
  relationshipBankColumns,
  relationshipCallColumns,
  useRelationshipDetailData
} from './composables/useRelationshipDetailData'

const props = defineProps<{
  modelValue: boolean
  identity?: string
  caseId?: string | number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

const activeTab = ref('call')
const identity = computed(() => props.identity || '')
const caseId = computed(() => props.caseId)

const {
  call,
  bank,
  refreshAll
} = useRelationshipDetailData({
  identity,
  caseId
})

watch(() => props.modelValue, (value) => {
  if (value && identity.value) {
    refreshAll()
  }
})
</script>
