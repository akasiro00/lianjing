<template>
  <el-table
    :data="cases"
    class="case-list-table"
    row-class-name="clickable-row"
    @row-click="handleRowClick"
  >
    <el-table-column prop="case_name" label="案件名称">
      <template #default="{ row }">
        <div class="case-table-name">
          <el-icon v-if="row.password"><Lock /></el-icon>
          <span class="case-table-name-text">{{ row.case_name }}</span>
        </div>
      </template>
    </el-table-column>
    <el-table-column prop="case_number" label="案件编号" />
    <el-table-column prop="case_status" label="状态">
      <template #default="{ row }">
        <el-tag size="small" :type="getCaseStatusType(row.case_status)">
          {{ getCaseStatusLabel(row.case_status) }}
        </el-tag>
        <el-tag
          v-if="row.closed_status === 1"
          size="small"
          type="info"
          effect="dark"
          class="case-table-closed-tag"
        >
          结案
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column prop="case_start_time" label="立案时间">
      <template #default="{ row }">
        {{ formatCaseDate(row.case_start_time) }}
      </template>
    </el-table-column>
    <el-table-column label="操作" width="220" align="right">
      <template #default="{ row }">
        <div class="case-table-actions">
          <el-button link type="primary" @click.stop="emit('import', row)">导入</el-button>
          <el-button link type="primary" @click.stop="emit('analyze', row)">分析</el-button>
          <el-divider direction="vertical" />
          <el-dropdown trigger="click" @command="handleCommand($event, row)">
            <span class="el-dropdown-link" @click.stop>
              更多 <el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="!row.password" command="encrypt" :icon="Lock">
                  设置加密
                </el-dropdown-item>
                <el-dropdown-item v-if="row.password" command="updatePass" :icon="Key">
                  修改密码
                </el-dropdown-item>
                <el-dropdown-item v-if="row.password" command="removePass" :icon="Unlock">
                  清除密码
                </el-dropdown-item>
                <el-dropdown-item command="edit" :icon="Edit">
                  编辑信息
                </el-dropdown-item>
                <el-dropdown-item command="export" divided :icon="Download">
                  导出案件
                </el-dropdown-item>
                <el-dropdown-item v-if="row.closed_status !== 1" command="close" :icon="CircleClose">
                  结案
                </el-dropdown-item>
                <el-dropdown-item v-if="row.closed_status === 1" command="unclose" :icon="CircleCheck">
                  取消结案
                </el-dropdown-item>
                <el-dropdown-item command="delete" divided :icon="Delete" class="case-danger-command">
                  删除案件
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import {
  ArrowDown,
  CircleCheck,
  CircleClose,
  Delete,
  Download,
  Edit,
  Key,
  Lock,
  Unlock,
} from '@element-plus/icons-vue'
import type { Case } from '@/stores/case'
import {
  formatCaseDate,
  getCaseStatusLabel,
  getCaseStatusType,
} from './casePresentation'

defineProps<{
  cases: Case[]
}>()

const emit = defineEmits<{
  (event: 'import', caseItem: Case): void
  (event: 'analyze', caseItem: Case): void
  (event: 'command', command: string, caseItem: Case): void
}>()

const handleRowClick = (row: Case) => {
  emit('analyze', row)
}

const handleCommand = (command: string | number | object, row: Case) => {
  emit('command', String(command), row)
}
</script>
