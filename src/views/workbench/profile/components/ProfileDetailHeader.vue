<template>
  <div class="profile-detail-header">
    <div v-if="!profile.photo_path" class="profile-detail-avatar">
      <el-icon>
        <User v-if="profile.entity_type === 'person'" />
        <OfficeBuilding v-else />
      </el-icon>
    </div>
    <img
      v-else
      :src="formatPhotoUrl(profile.photo_path)"
      class="profile-detail-avatar-img"
      alt="Avatar"
    />

    <div class="profile-detail-header-info">
      <div class="profile-detail-header-top">
        <h1>{{ profile.name || '未知' }}</h1>
        <span class="profile-detail-entity-badge">
          {{ profile.entity_type === 'person' ? '人员' : '单位' }}
        </span>

        <div class="profile-detail-actions">
          <el-button text type="primary" size="small" @click="$emit('manage')">
            <el-icon><Setting /></el-icon>
            <span>数据管理</span>
          </el-button>
          <el-button text type="primary" size="small" @click="$emit('export')">
            <el-icon><Document /></el-icon>
            <span>导出报告</span>
          </el-button>
        </div>
      </div>

      <div class="profile-detail-info-grid">
        <div
          v-for="field in infoFields"
          :key="field.key"
          class="profile-detail-info-item"
          :class="{ 'full-width': field.fullWidth }"
        >
          <span class="profile-detail-label">{{ field.label }}：</span>
          <span class="profile-detail-value" :class="{ mono: field.mono }">
            {{ field.value }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Document, OfficeBuilding, Setting, User } from '@element-plus/icons-vue'

interface ProfileHeaderField {
  key: string
  label: string
  value: string
  fullWidth?: boolean
  mono?: boolean
}

const props = defineProps<{
  profile: Record<string, any>
}>()

defineEmits<{
  (event: 'manage'): void
  (event: 'export'): void
}>()

const hasText = (value: unknown) => {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

const extraValue = (key: string) => props.profile.extra_data?.[key]

const formatPhones = (phones: unknown) => {
  if (!Array.isArray(phones) || phones.length === 0) return ''
  const preview = phones.slice(0, 3).join('，')
  return phones.length > 3 ? `${preview}... (共${phones.length}个)` : preview
}

const createField = (
  key: string,
  label: string,
  value: unknown,
  options: Pick<ProfileHeaderField, 'fullWidth' | 'mono'> = {},
): ProfileHeaderField | null => {
  if (!hasText(value)) return null

  return {
    key,
    label,
    value: String(value),
    ...options,
  }
}

const infoFields = computed(() => {
  return [
    createField('gender', '性别', props.profile.gender),
    createField('ethnicity', '民族', extraValue('民族')),
    createField('nativePlace', '籍贯', extraValue('籍贯')),
    createField('birthDate', '出生日期', props.profile.birth_date),
    createField('education', '学历', extraValue('学历')),
    createField('maritalStatus', '婚姻状况', extraValue('婚姻状况')),
    createField('politicalStatus', '政治面貌', extraValue('政治面貌')),
    createField('occupation', '职业', extraValue('职业')),
    createField('employer', '工作单位', extraValue('工作单位')),
    createField('idCard', '身份证号', props.profile.id_card, { fullWidth: true, mono: true }),
    createField('creditCode', '统一社会信用代码', props.profile.credit_code, { fullWidth: true, mono: true }),
    createField('phones', '联系电话', formatPhones(props.profile.phones), { fullWidth: true }),
    createField('registeredAddress', '户籍地址', props.profile.addresses?.[0], { fullWidth: true }),
    createField('currentAddress', '现住址', extraValue('其它地址'), { fullWidth: true }),
  ].filter(Boolean) as ProfileHeaderField[]
})

const formatPhotoUrl = (path: string) => {
  if (!path) return ''
  if (path.startsWith('http')) return path
  return `atom:///${path.replace(/\\/g, '/')}`
}
</script>
