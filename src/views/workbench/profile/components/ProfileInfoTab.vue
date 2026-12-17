<template>
  <div class="profile-info-grid">
    <ProfileInfoCard
      v-for="section in listSections"
      :key="section.key"
      :title="section.title"
      :count="section.items.length"
      :empty="section.items.length === 0"
      :expanded="expandedState[section.key]"
      :show-footer="section.items.length > maxCollapsedItems"
      @toggle="toggleExpand(section.key)"
    >
      <div v-for="item in section.items" :key="item" class="profile-info-item">
        <span class="profile-info-item-value">{{ item }}</span>
        <button
          v-if="section.copyable"
          class="profile-info-action"
          title="复制"
          @click="copyText(item)"
        >
          <el-icon><CopyDocument /></el-icon>
        </button>
        <button
          v-if="section.searchType"
          class="profile-info-action"
          :title="section.searchType === 'bank' ? '查看流水' : '查看话单'"
          @click="viewTransactions(item, section.searchType)"
        >
          <el-icon><Search /></el-icon>
        </button>
      </div>
    </ProfileInfoCard>

    <ProfileInfoCard
      v-if="hasDriverLicense"
      title="驾驶证信息"
      :show-count="false"
      :empty="false"
      :expanded="expandedState.driver_license"
      :show-footer="driverLicenseEntries.length > 6"
      @toggle="toggleExpand('driver_license')"
    >
      <div v-if="typeof profile.driver_license === 'string'" class="profile-info-item">
        <span class="profile-info-item-value">{{ profile.driver_license }}</span>
      </div>
      <div v-else class="profile-extra-grid">
        <div v-for="[key, value] in driverLicenseEntries" :key="key" class="profile-extra-item">
          <span class="profile-extra-label">{{ key }}</span>
          <span class="profile-extra-value">{{ value }}</span>
        </div>
      </div>
    </ProfileInfoCard>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, reactive } from 'vue'
import { CopyDocument, Search } from '@element-plus/icons-vue'
import ProfileInfoCard from './ProfileInfoCard.vue'

type SearchType = 'bank' | 'call'

interface ProfileInfoSection {
  key: string
  title: string
  items: string[]
  copyable?: boolean
  searchType?: SearchType
}

const maxCollapsedItems = 5

const props = defineProps<{
  profile: any
}>()

const openTab = inject<(id: string, props?: any) => void>('openTab')
const expandedState = reactive<Record<string, boolean>>({
  phones: false,
  accounts: false,
  properties: false,
  vehicles: false,
  passports: false,
  driver_license: false,
})

const listSections = computed<ProfileInfoSection[]>(() => {
  const sections: ProfileInfoSection[] = [
    {
      key: 'phones',
      title: '关联手机',
      items: toStringList(props.profile.phones),
      copyable: true,
      searchType: 'call',
    },
    {
      key: 'accounts',
      title: '银行账户',
      items: toStringList(props.profile.accounts),
      copyable: true,
      searchType: 'bank',
    },
    {
      key: 'properties',
      title: '关联房产',
      items: toStringList(props.profile.properties),
    },
    {
      key: 'vehicles',
      title: '关联车辆',
      items: toStringList(props.profile.vehicles),
    },
  ]

  const passports = toStringList(props.profile.passports)
  if (passports.length > 0) {
    sections.push({
      key: 'passports',
      title: '出入境证件',
      items: passports,
    })
  }

  return sections
})

const hasDriverLicense = computed(() => {
  const license = props.profile.driver_license
  if (!license) return false
  if (typeof license === 'string') return license.trim().length > 0
  return Object.keys(license).length > 0
})

const driverLicenseEntries = computed(() => {
  const license = props.profile.driver_license
  if (!license || typeof license === 'string') return []
  return Object.entries(license)
})

const toggleExpand = (key: string) => {
  expandedState[key] = !expandedState[key]
}

const copyText = (text: string) => {
  void navigator.clipboard.writeText(text)
}

const viewTransactions = (value: string, type: SearchType) => {
  if (!value || !openTab) return

  openTab('data-view', {
    dataType: type,
    globalSearch: type === 'bank' ? `本方卡号:${value}` : `本机号码:${value}`,
  })
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => String(item || '').trim()).filter(Boolean)
}
</script>
