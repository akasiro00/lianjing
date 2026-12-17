<template>
  <div class="case-list-container">
    <div class="case-list-filter">
      <div class="case-list-filter-left">
        <h2 class="case-list-title">案件管理</h2>
      </div>
      <div class="case-list-filter-right">
        <el-input
          v-model="filter.keyword"
          placeholder="搜索案件名称或编号"
          class="case-list-search"
          clearable
          @clear="search"
          @keyup.enter="search"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <el-button-group class="case-list-view-toggle">
          <el-tooltip content="卡片视图" placement="top">
            <el-button :type="viewMode === 'grid' ? 'primary' : 'default'" @click="setViewMode('grid')">
              <el-icon><Grid /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip content="列表视图" placement="top">
            <el-button :type="viewMode === 'list' ? 'primary' : 'default'" @click="setViewMode('list')">
              <el-icon><List /></el-icon>
            </el-button>
          </el-tooltip>
        </el-button-group>

        <el-button type="primary" @click="openNewCaseModal">
          <el-icon><Plus /></el-icon>
          新增案件
        </el-button>
        <el-button plain @click="openImportCaseModal">
          <el-icon><Upload /></el-icon>
          导入
        </el-button>
      </div>
    </div>

    <div class="case-list-content">
      <div v-if="loading" class="cases-grid">
        <el-row :gutter="20">
          <el-col v-for="n in 8" :key="n" :xs="24" :sm="12" :md="8" :lg="6" :xl="4">
            <el-card class="case-skeleton-card">
              <Skeleton height="180px" border-radius="8px" />
              <div class="case-skeleton-body">
                <Skeleton width="60%" height="20px" class="case-skeleton-title" />
                <Skeleton width="40%" height="16px" />
              </div>
            </el-card>
          </el-col>
        </el-row>
      </div>

      <div v-else-if="viewMode === 'grid'" class="cases-grid case-list-fade-in">
        <el-row :gutter="20">
          <el-col v-for="caseItem in cases" :key="caseItem.id" :xs="24" :sm="12" :md="8" :lg="6" :xl="4">
            <CaseCard
              :c="caseItem"
              class="hover-scale"
              @click="handleAnalyze(caseItem)"
              @import="handleImport(caseItem)"
              @analyze="handleAnalyze(caseItem)"
              @command="handleCommand"
            />
          </el-col>
        </el-row>
        <el-empty v-if="cases.length === 0" description="暂无案件数据" />
      </div>

      <div v-else class="cases-list case-list-fade-in">
        <CaseListTable
          :cases="cases"
          @import="handleImport"
          @analyze="handleAnalyze"
          @command="handleCommand"
        />
      </div>
    </div>

    <NewCaseModal v-if="showNewCase" v-model:show="showNewCase" @created="refresh" />
    <EditCaseModal
      v-if="showEditCase && currentCase"
      v-model:show="showEditCase"
      :case-data="currentCase"
      @updated="refresh"
    />
    <ImportCaseModal v-if="showImportCase" v-model:show="showImportCase" @success="refresh" />
    <ExportCaseModal
      v-if="showExportCase && currentCase"
      v-model:show="showExportCase"
      :case-id="Number(currentCase.id)"
    />
    <PasswordModal
      v-if="showPasswordModal && currentCase"
      v-model:show="showPasswordModal"
      :mode="passwordModalMode"
      :case-id="Number(currentCase.id)"
      @success="handlePasswordSuccess"
    />
  </div>
</template>

<script setup lang="ts">
import { Grid, List, Plus, Search, Upload } from '@element-plus/icons-vue'
import CaseCard from '@/components/case/CaseCard.vue'
import CaseListTable from '@/components/case/CaseListTable.vue'
import Skeleton from '@/components/common/Skeleton.vue'
import EditCaseModal from '@/components/EditCaseModal.vue'
import ExportCaseModal from '@/components/ExportCaseModal.vue'
import ImportCaseModal from '@/components/ImportCaseModal.vue'
import NewCaseModal from '@/components/NewCaseModal.vue'
import PasswordModal from '@/components/PasswordModal.vue'
import { useCaseListController } from './case-list/useCaseListController'

const {
  viewMode,
  filter,
  showNewCase,
  showEditCase,
  showImportCase,
  showExportCase,
  showPasswordModal,
  passwordModalMode,
  currentCase,
  cases,
  loading,
  search,
  refresh,
  setViewMode,
  openNewCaseModal,
  openImportCaseModal,
  handleImport,
  handleAnalyze,
  handleCommand,
  handlePasswordSuccess,
} = useCaseListController()
</script>
