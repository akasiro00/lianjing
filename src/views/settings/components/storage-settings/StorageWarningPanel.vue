<template>
  <div class="storage-warning-section">
    <el-divider />

    <el-alert
      title="注意事项"
      type="warning"
      :closable="false"
    >
      <ul>
        <li v-for="item in items" :key="item.text">
          <strong v-if="item.strong">{{ item.text }}</strong>
          <template v-else>{{ item.text }}</template>
        </li>
      </ul>
    </el-alert>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  items: Array<{
    text: string
    strong?: boolean
  }>
}>()
</script>
