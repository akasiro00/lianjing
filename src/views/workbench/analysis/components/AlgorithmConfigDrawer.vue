<template>
  <transition name="slide-up">
    <div v-if="plugin" class="config-drawer-overlay" @click="$emit('close')">
      <div class="config-drawer" @click.stop>
        <div class="drawer-header">
          <h3>配置: {{ plugin.name }}</h3>
          <button class="close-btn" @click="$emit('close')">×</button>
        </div>
        <div class="drawer-body">
          <AlgorithmConfigPanel
            :plugin-id="plugin.id"
            :algorithm-name="plugin.name"
            :params-schema="paramsSchema"
            :model-value="modelValue"
            @update:model-value="$emit('update-param', plugin.id, $event)"
          />
        </div>
        <div class="drawer-footer">
          <button class="btn-confirm" @click="$emit('close')">确认配置</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AlgorithmConfigPanel from '../../components/AlgorithmConfigPanel.vue'
import { getPluginParamSchema } from '../utils/pluginPresentation'

const props = defineProps<{
  plugin: any | null
  modelValue: any
}>()

defineEmits<{
  close: []
  'update-param': [pluginId: string, value: any]
}>()

const paramsSchema = computed(() => getPluginParamSchema(props.plugin))
</script>
