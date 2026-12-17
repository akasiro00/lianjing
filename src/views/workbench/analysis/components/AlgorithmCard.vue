<template>
  <div
    class="algo-card"
    :class="{ selected }"
    @click="$emit('toggle', plugin.id)"
  >
    <div class="algo-card-header">
      <div class="algo-icon-wrapper">{{ icon }}</div>
      <div class="algo-checkbox-wrapper">
        <div class="algo-custom-checkbox" :class="{ checked: selected }"></div>
      </div>
    </div>

    <div class="algo-card-body">
      <h4 class="algo-name">{{ plugin.name }}</h4>
      <p class="algo-desc">{{ plugin.description || '暂无描述' }}</p>
    </div>

    <div class="algo-card-footer" @click.stop>
      <button class="btn-config" :class="{ active: configuring }" @click="$emit('configure', plugin)">
        配置参数
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  plugin: any
  icon: string
  selected: boolean
  configuring: boolean
}>()

defineEmits<{
  toggle: [id: string]
  configure: [plugin: any]
}>()
</script>
