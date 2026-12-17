<template>
  <div class="profile-container">
    <ProfileSidebar
      :profiles="profiles"
      :loading="loading"
      :current-profile-id="currentProfileId"
      :entity-type="entityType"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :is-selection-mode="isSelectionMode"
      :selected-profile-ids="selectedProfileIds"
      @update:entityType="handleEntityTypeUpdate"
      @refresh="loadProfiles"
      @select="selectProfile"
      @toggle-selection="toggleSelectionMode"
      @toggle-profile="toggleProfileSelection"
      @batch-merge="handleBatchMerge"
      @prev-page="prevPage"
      @next-page="nextPage"
      @search="handleSearch"
      @analysis-funds="handleAnalysisFunds"
      @analysis-rules="handleAnalysisRules"
    />

    <main class="main-content">
      <div v-if="currentProfile" class="profile-detail">
        <ProfileDetailHeader
          :profile="currentProfile"
          @manage="manageDrawerVisible = true"
          @export="handleExportReport"
        />

        <div class="profile-tabs">
          <button class="tab-btn" :class="{ active: currentTab === 'info' }" @click="currentTab = 'info'">
            基础信息
          </button>
          <button class="tab-btn" :class="{ active: currentTab === 'graph' }" @click="currentTab = 'graph'">
            关系网络
          </button>
          <button class="tab-btn" :class="{ active: currentTab === 'timeline' }" @click="currentTab = 'timeline'">
            时间轨迹
          </button>
        </div>

        <ProfileInfoTab
          v-if="currentTab === 'info'"
          :profile="currentProfile"
        />

        <div v-else-if="currentTab === 'graph'" class="tab-content">
          <RelationshipGraph
            :data="graphData"
            :case-id="currentCaseId"
            @expand-node="handleExpandNode"
          />
        </div>

        <div v-else-if="currentTab === 'timeline'" class="tab-content">
          <Timeline :events="timelineData" />
        </div>

        <div v-if="Object.keys(currentProfile.linked_data || {}).length" class="profile-stats-section">
          <h3>关联数据统计</h3>
          <div class="profile-stats-grid">
            <div
              v-for="(count, table) in currentProfile.linked_data"
              :key="table"
              class="profile-stat-item"
            >
              <div class="profile-stat-label">{{ getTableDisplayName(String(table)) }}</div>
              <div class="profile-stat-value">{{ count }} 条</div>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="profile-empty-state">
        <div class="profile-empty-icon">未选择</div>
        <h3>请选择左侧人员查看画像</h3>
        <p v-if="profiles.length === 0" class="profile-empty-hint">
          尚未导入人物档案数据<br />
          请先导入公安个人信息或廉政档案
        </p>
      </div>
    </main>

    <ProfileManageDrawer
      v-model:visible="manageDrawerVisible"
      :profile="currentProfile"
      @unlink="handleUnlinkAttribute"
    />

    <ProfileMergeDialog
      v-model:visible="mergeDialogVisible"
      :selected-profiles="selectedProfilesForMerge"
      :loading="merging"
      @confirm="confirmMerge"
    />
  </div>
</template>

<script setup lang="ts">
import ProfileSidebar from './profile/components/ProfileSidebar.vue'
import ProfileDetailHeader from './profile/components/ProfileDetailHeader.vue'
import ProfileInfoTab from './profile/components/ProfileInfoTab.vue'
import ProfileManageDrawer from './profile/components/ProfileManageDrawer.vue'
import ProfileMergeDialog from './profile/components/ProfileMergeDialog.vue'
import RelationshipGraph from './components/RelationshipGraph.vue'
import Timeline from './components/Timeline.vue'
import {
  useProfileWorkspaceController,
  type ProfileViewProps,
} from './profile/composables/useProfileWorkspaceController'

const props = defineProps<ProfileViewProps>()

const {
  profiles,
  currentProfileId,
  currentProfile,
  loading,
  entityType,
  page,
  pageSize,
  total,
  graphData,
  timelineData,
  currentTab,
  currentCaseId,
  manageDrawerVisible,
  isSelectionMode,
  selectedProfileIds,
  mergeDialogVisible,
  merging,
  selectedProfilesForMerge,
  loadProfiles,
  selectProfile,
  prevPage,
  nextPage,
  handleExpandNode,
  toggleSelectionMode,
  toggleProfileSelection,
  handleBatchMerge,
  confirmMerge,
  handleEntityTypeUpdate,
  handleSearch,
  handleAnalysisFunds,
  handleAnalysisRules,
  handleUnlinkAttribute,
  handleExportReport,
  getTableDisplayName,
} = useProfileWorkspaceController(props)
</script>
