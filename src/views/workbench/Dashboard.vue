<template>
  <div class="dashboard-container dashboard-fade-in">
    <div class="dashboard-header">
      <h2 class="dashboard-title">分析概览</h2>
      <div class="dashboard-subtitle">实时监控案件数据与分析进度</div>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <el-card class="dashboard-chart-card" shadow="hover">
          <template #header>
            <div class="dashboard-card-header">
              <span class="dashboard-header-title">月度案件趋势</span>
              <el-tag size="small" effect="plain">2024年度</el-tag>
            </div>
          </template>
          <BaseChart :options="trendOptions" height="350px" theme="pro-theme" />
        </el-card>
      </el-col>

      <el-col :span="8">
        <el-card class="dashboard-chart-card" shadow="hover">
          <template #header>
            <div class="dashboard-card-header">
              <span class="dashboard-header-title">案件状态分布</span>
            </div>
          </template>
          <BaseChart :options="pieOptions" height="350px" theme="pro-theme" />
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="dashboard-activity-row">
      <el-col :span="24">
        <el-card class="dashboard-chart-card" shadow="hover">
          <template #header>
            <div class="dashboard-card-header">
              <span class="dashboard-header-title">近期分析活跃度</span>
            </div>
          </template>
          <BaseChart :options="barOptions" height="300px" theme="pro-theme" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import BaseChart from '../../components/BaseChart.vue'
import { useDashboardCharts } from './dashboard/useDashboardCharts'

const {
  trendOptions,
  pieOptions,
  barOptions,
} = useDashboardCharts()
</script>
