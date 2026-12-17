<template>
  <div class="case-card" @click="$emit('click', c)">
    <div class="card-header">
      <div class="header-main">
         <div class="icon-wrapper">
             <el-icon><Folder /></el-icon>
         </div>
         <span class="case-name" :title="c.case_name">{{ c.case_name }}</span>
         <el-icon v-if="c.password" class="lock-icon" title="已加密"><Lock /></el-icon>
      </div>
      <div class="folder-ear"></div>
    </div>
    
    <div class="card-body">
         <div class="status-indicator">
            <el-tag size="small" :type="getStatusType(c.case_status)">{{ c.case_status || '立案' }}</el-tag>
            <el-tag v-if="c.closed_status === 1" size="small" type="info" effect="dark" class="closed-tag">结案</el-tag>
         </div>
         
         <div class="meta-row">
            <span class="label">编号</span>
            <span class="value">{{ c.case_number }}</span>
         </div>
         <div class="meta-row">
            <span class="label">时间</span>
            <span class="value">{{ formatDate(c.case_start_time) }}</span>
         </div>
         
         <p class="description">{{ c.description || '暂无简介' }}</p>
    </div>
    
    <div class="card-footer" @click.stop>
        <el-tooltip content="导入数据" placement="top">
            <div class="action-btn" @click="$emit('import', c)">
                <el-icon><Upload /></el-icon>
            </div>
        </el-tooltip>
        <el-tooltip content="智能分析" placement="top">
            <div class="action-btn" @click="$emit('analyze', c)">
                <el-icon><DataAnalysis /></el-icon>
            </div>
        </el-tooltip>
        <el-tooltip content="更多操作" placement="top">
            <el-dropdown trigger="click" @command="(cmd: string) => $emit('command', cmd, c)">
                <div class="action-btn">
                    <el-icon><MoreFilled /></el-icon>
                </div>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-if="!c.password" command="encrypt" :icon="Lock">设置加密</el-dropdown-item>
                    <el-dropdown-item v-if="c.password" command="updatePass" :icon="Key">修改密码</el-dropdown-item>
                    <el-dropdown-item v-if="c.password" command="removePass" :icon="Unlock">清除密码</el-dropdown-item>
                    <el-dropdown-item command="edit" :icon="Edit">编辑信息</el-dropdown-item>
                    <el-dropdown-item command="export" divided :icon="Download">导出案件</el-dropdown-item>
                    <el-dropdown-item v-if="c.closed_status !== 1" command="close" :icon="CircleClose">结案</el-dropdown-item>
                    <el-dropdown-item v-if="c.closed_status === 1" command="unclose" :icon="CircleCheck">取消结案</el-dropdown-item>
                    <el-dropdown-item command="delete" divided :icon="Delete" class="case-danger-command">删除案件</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
            </el-dropdown>
        </el-tooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  CircleCheck,
  CircleClose,
  DataAnalysis,
  Delete,
  Download,
  Edit,
  Folder,
  Key,
  Lock,
  MoreFilled,
  Unlock,
  Upload,
} from '@element-plus/icons-vue'
import type { Case } from '../../stores/case'
import {
  formatCaseDate,
  getCaseStatusType,
} from './casePresentation'

defineProps<{
  c: Case
}>()

defineEmits<{
  (e: 'click', c: Case): void
  (e: 'import', c: Case): void
  (e: 'analyze', c: Case): void
  (e: 'command', cmd: string, c: Case): void
}>()

const formatDate = formatCaseDate
const getStatusType = getCaseStatusType
</script>
