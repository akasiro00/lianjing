<template>
  <div class="intelligence-objects-section">
    <div class="intelligence-search-area">
      <el-input v-model="localSearchQuery" placeholder="搜索人员/公司" prefix-icon="Search" />
      <el-button
        class="intelligence-build-profile-button"
        type="primary"
        :loading="loading"
        @click="$emit('build-profile')"
      >
        生成/刷新画像
      </el-button>

      <div class="intelligence-batch-bar">
        <div class="intelligence-batch-title">档案实体列表</div>
        <div class="intelligence-batch-actions">
          <el-button
            v-if="!selectionMode"
            link
            type="primary"
            size="small"
            @click="$emit('toggle-selection-mode')"
          >
            <el-icon class="intelligence-action-icon"><Edit /></el-icon>
            批量合并
          </el-button>
          <template v-else>
            <el-button
              type="primary"
              size="small"
              :disabled="selectedEntityIds.length < 2"
              @click="$emit('request-merge')"
            >
              合并
            </el-button>
            <el-button size="small" @click="$emit('toggle-selection-mode')">取消</el-button>
          </template>
        </div>
      </div>

      <div v-if="loading" class="intelligence-progress">
        <el-progress :percentage="progress.percent" :format="formatProgress" />
        <div class="intelligence-progress-message">{{ progress.message }}</div>
      </div>
    </div>

    <div class="intelligence-entity-list-wrapper">
      <div class="intelligence-entity-list">
        <div
          v-for="entity in entities"
          :key="entity.id"
          class="intelligence-entity-item"
          :class="{ active: selectedEntity && selectedEntity.id === entity.id }"
          @click="$emit('focus-entity', entity)"
        >
          <div v-if="selectionMode" class="intelligence-entity-checkbox" @click.stop>
            <el-checkbox
              :model-value="selectedEntityIds.includes(entity.id)"
              @change="$emit('toggle-entity-selection', entity.id)"
            />
          </div>
          <div
            class="intelligence-entity-avatar"
            :class="entity.entity_type === 'company' ? 'is-company' : 'is-person'"
          >
            <el-icon>
              <component :is="entity.entity_type === 'company' ? 'OfficeBuilding' : 'UserFilled'" />
            </el-icon>
          </div>
          <div class="intelligence-entity-info">
            <div class="intelligence-entity-name">{{ entity.name }}</div>
            <div class="intelligence-entity-meta">
              <span class="intelligence-entity-type-label">
                {{ entity.entity_type === 'company' ? '企业' : '个人' }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Edit } from '@element-plus/icons-vue'

interface IntelligenceEntity {
  id: string | number
  name: string
  entity_type?: string
  [key: string]: unknown
}

const props = defineProps<{
  searchQuery: string
  entities: IntelligenceEntity[]
  loading: boolean
  progress: {
    percent: number
    message: string
  }
  selectedEntity: IntelligenceEntity | null
  selectionMode: boolean
  selectedEntityIds: Array<string | number>
  formatProgress: (percentage: number) => string
}>()

const emit = defineEmits<{
  (event: 'update:searchQuery', value: string): void
  (event: 'build-profile'): void
  (event: 'toggle-selection-mode'): void
  (event: 'toggle-entity-selection', id: string | number): void
  (event: 'request-merge'): void
  (event: 'focus-entity', entity: IntelligenceEntity): void
}>()

const localSearchQuery = computed({
  get: () => props.searchQuery,
  set: (value: string) => emit('update:searchQuery', value)
})
</script>
