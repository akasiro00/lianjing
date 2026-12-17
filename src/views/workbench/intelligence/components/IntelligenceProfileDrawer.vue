<template>
  <el-drawer
    v-model="drawerVisible"
    :title="entity ? entity.name : '详情'"
    direction="rtl"
    size="500px"
    :destroy-on-close="true"
    :append-to-body="true"
  >
    <div v-if="entity" class="intelligence-profile-drawer-content">
      <div class="intelligence-drawer-header">
        <div class="intelligence-drawer-header-left">
          <div v-if="entity.photo_path" class="intelligence-profile-photo">
            <el-image
              :src="formatPath(entity.photo_path)"
              :preview-src-list="[formatPath(entity.photo_path)]"
              fit="cover"
              class="intelligence-profile-photo-image"
            >
              <template #error>
                <div class="intelligence-image-slot">
                  <el-icon><Picture /></el-icon>
                </div>
              </template>
            </el-image>
          </div>
          <div class="intelligence-drawer-header-info">
            <el-tag size="small">{{ entity.entity_type === 'company' ? '企业' : '个人' }}</el-tag>
            <span v-if="entity.id_card" class="intelligence-id-text">{{ entity.id_card }}</span>
          </div>
        </div>
      </div>

      <el-descriptions :column="1" border size="small" class="intelligence-profile-info">
        <el-descriptions-item v-if="entity.id_card" label="身份证号">{{ entity.id_card }}</el-descriptions-item>
        <el-descriptions-item v-if="entity.gender" label="性别">{{ entity.gender }}</el-descriptions-item>
        <el-descriptions-item v-if="entity.birth_date" label="出生日期">{{ entity.birth_date }}</el-descriptions-item>
        <el-descriptions-item v-if="entity.province" label="籍贯/省份">{{ entity.province }}</el-descriptions-item>
        <el-descriptions-item v-if="entity.phones" label="联系电话">
          <div v-for="phone in toList(entity.phones)" :key="phone">{{ phone }}</div>
        </el-descriptions-item>
        <el-descriptions-item v-if="entity.addresses" label="地址">
          <div v-for="addr in toList(entity.addresses)" :key="addr">{{ addr }}</div>
        </el-descriptions-item>
        <el-descriptions-item v-if="entity.accounts" label="银行账号">
          <div v-for="account in toList(entity.accounts)" :key="account">{{ account }}</div>
        </el-descriptions-item>

        <el-descriptions-item v-if="hasParsedValue(entity.driver_license)" label="驾驶证">
          <div v-if="typeof parseJson(entity.driver_license) === 'string'">
            {{ parseJson(entity.driver_license) }}
          </div>
          <div v-else>
            <el-tag
              v-for="(val, key) in parseJson(entity.driver_license)"
              :key="String(key)"
              class="intelligence-inline-tag"
              size="small"
            >
              {{ key }}: {{ val }}
            </el-tag>
          </div>
        </el-descriptions-item>

        <el-descriptions-item v-if="toList(entity.vehicles).length" label="关联车辆">
          <div v-for="vehicle in toList(entity.vehicles)" :key="vehicle">
            <el-tag class="intelligence-asset-tag" size="small" effect="plain" type="info">
              🚗 {{ vehicle }}
            </el-tag>
          </div>
        </el-descriptions-item>

        <el-descriptions-item v-if="toList(entity.passports).length" label="出入境证件">
          <div v-for="passport in toList(entity.passports)" :key="passport">
            <el-tag class="intelligence-asset-tag" size="small" effect="plain" type="success">
              🛂 {{ passport }}
            </el-tag>
          </div>
        </el-descriptions-item>

        <el-descriptions-item v-if="toList(entity.properties).length" label="不动产">
          <div v-for="property in toList(entity.properties)" :key="property">
            <el-tag class="intelligence-asset-tag" size="small" effect="plain" type="warning">
              🏠 {{ property }}
            </el-tag>
          </div>
        </el-descriptions-item>
      </el-descriptions>

      <div v-if="entity.extra_data" class="intelligence-extra-data">
        <el-divider content-position="left">扩展信息</el-divider>
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item
            v-for="(val, key) in parseJson(entity.extra_data)"
            :key="String(key)"
            :label="getFieldLabel(key)"
          >
            {{ val }}
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <el-divider content-position="left">活动轨迹</el-divider>
      <TimelineView :activities="timelineData" />
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Picture } from '@element-plus/icons-vue'
import TimelineView from '@/components/profile/TimelineView.vue'
import { getFieldLabel as getGlobalFieldLabel } from '@/utils/fields'

type ProfileEntity = Record<string, any>

const props = defineProps<{
  visible: boolean
  entity: ProfileEntity | null
  timelineData: any[]
}>()

const emit = defineEmits<{
  (event: 'update:visible', value: boolean): void
}>()

const drawerVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value)
})

const parseJson = (value: unknown) => {
  if (!value) return null
  try {
    return typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    return value
  }
}

const toList = (value: unknown) => {
  const parsed = parseJson(value)
  if (!parsed) return []
  return Array.isArray(parsed) ? parsed : [parsed]
}

const hasParsedValue = (value: unknown) => {
  const parsed = parseJson(value)
  if (Array.isArray(parsed)) return parsed.length > 0
  if (parsed && typeof parsed === 'object') return Object.keys(parsed).length > 0
  return Boolean(parsed)
}

const formatPath = (path: string) => {
  if (!path) return ''
  const normalized = path.replace(/\\/g, '/')
  if (normalized.startsWith('http') || normalized.startsWith('file://')) return normalized
  return `atom:///${normalized}`
}

const getFieldLabel = (key: string | number) => getGlobalFieldLabel(null, String(key))
</script>
