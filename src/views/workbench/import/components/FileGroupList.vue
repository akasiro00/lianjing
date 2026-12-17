
<template>
  <div class="groups-panel">
    <div class="panel-title">识别结果 ({{ Object.keys(groups).length }})</div>
    <el-scrollbar>
      <div class="groups-list">
        <div 
          v-for="(group, key) in groups" 
          :key="key"
          class="group-item"
          :class="{ active: activeGroupKey === key }"
          @click="$emit('update:activeGroupKey', String(key))"
        >
          <div class="group-header">
            <div class="group-title">
              <span class="group-name">{{ getGroupIndex(String(key)) }}</span>
              <el-tag
                v-if="group.sheetRole === 'account_info'"
                class="group-role-tag"
                size="small"
                type="info"
                effect="plain"
              >
                开户信息
              </el-tag>
              <el-tag
                v-else-if="hasCompletionValues(group)"
                class="group-role-tag"
                size="small"
                type="success"
                effect="plain"
              >
                已补全
              </el-tag>
            </div>
            <el-button
              class="remove-group-btn"
              circle
              size="small"
              @click.stop="$emit('remove-group', String(key))"
            >
              <el-icon><Close /></el-icon>
            </el-button>
          </div>

          <div class="group-status" @click.stop>
             <el-select 
                :model-value="group.dataType" 
                @update:model-value="(val: string) => $emit('update-group-type', String(key), val)"
                size="small" 
                placeholder="请选择类型"
                class="full-width-control"
                clearable
             >
                <el-option 
                    v-for="type in availableTypes" 
                    :key="type.value" 
                    :label="type.label" 
                    :value="type.value" 
                />
             </el-select>
             <div v-if="group.sheetRole === 'account_info'" class="context-sheet-hint">
                作为开户信息来源，无需导入
             </div>
          </div>

          <div class="group-files">
            <div class="file-name">
              <el-icon><Document /></el-icon>
              <span v-if="group.sheetName && group.sheetName !== 'CSV'">{{ group.sheetName }}</span>
              <span v-else>{{ getFileName(group.filePath) }}</span>
            </div>
          </div>
        </div>
      </div>
    </el-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { Close, Document } from '@element-plus/icons-vue';
import { getDataConfig, initFields, type DataConfigType } from '@/utils/fields';
import type { Group } from '@/composables/useImportLogic';

const props = defineProps<{
  groups: Record<string, Group>;
  activeGroupKey: string | null;
}>();

const emit = defineEmits(['update:activeGroupKey', 'remove-group', 'update-group-type']);

// 使用动态配置
const availableTypes = computed(() => {
    const config = getDataConfig();
    return Object.entries(config).map(([key, conf]: [string, any]) => ({
        label: (conf as DataConfigType).label,
        value: key
    }));
});

onMounted(async () => {
    // 确保配置已加载
    await initFields();
});

const getGroupIndex = (key: string) => {
  const group = props.groups[key]
  if (group && group.sheetName) {
    const fileName = getFileName(group.filePath)
    return `${fileName} - ${group.sheetName}`
  } else {
    return `结构组 ${Object.keys(props.groups).indexOf(key) + 1}`
  }
}

const getFileName = (path: string) => {
  return path.split(/[\\/]/).pop()
}

const hasCompletionValues = (group: Group) => (
  Boolean(group.completionValues && Object.keys(group.completionValues).length > 0)
)
</script>

