<template>
  <el-timeline v-if="events.length > 0">
    <el-timeline-item
      v-for="(activity, index) in events"
      :key="`${activity.event_time || ''}-${index}`"
      :timestamp="formatTimelineTime(activity.event_time)"
      :type="getTimelineTagType(activity.event_type)"
      :color="getTimelineColor(activity.event_type)"
      placement="top"
    >
      <el-card class="timeline-card shadow-hover">
        <div class="timeline-card-header">
          <el-tag
            size="small"
            :type="getTimelineTagType(activity.event_type)"
            effect="dark"
            class="timeline-type-tag"
          >
            {{ getTimelineTypeName(activity.event_type) }}
          </el-tag>
          <h4>{{ activity.event_summary }}</h4>
        </div>

        <div v-if="activity.location" class="timeline-meta-info">
          <el-icon><Location /></el-icon>
          {{ activity.location }}
        </div>
        <div v-if="activity.details" class="timeline-meta-info">
          <span class="timeline-detail-text">{{ activity.details }}</span>
        </div>
      </el-card>
    </el-timeline-item>
  </el-timeline>
  <el-empty v-else description="暂无符合条件的轨迹数据" />
</template>

<script setup lang="ts">
import { Location } from '@element-plus/icons-vue'
import {
  formatTimelineTime,
  getTimelineColor,
  getTimelineTagType,
  getTimelineTypeName,
  type TimelineEvent
} from './timelinePresentation'

defineProps<{
  events: TimelineEvent[]
}>()
</script>
