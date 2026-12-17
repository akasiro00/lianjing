<template>
  <el-drawer
    :model-value="visible"
    @update:model-value="$emit('update:visible', $event)"
    title="数据治理"
    direction="rtl"
    size="400px"
  >
    <div class="manage-drawer-content" v-if="profile">
      <p class="manage-tip">在此处移除被错误关联的数据。移除后，相关联的原始数据将不再归属于此档案。</p>
      
      <el-collapse accordion>
        <el-collapse-item
          v-for="group in manageableGroups"
          :key="group.key"
          :title="group.title"
          :name="group.key"
        >
          <div v-if="!getProfileItems(group.key).length" class="empty-text">无数据</div>
          <div v-else class="manage-list">
            <div v-for="item in getProfileItems(group.key)" :key="item" class="manage-item">
              <span>{{ item }}</span>
              <el-button type="danger" link size="small" @click="$emit('unlink', group.key, item)">
                移除
              </el-button>
            </div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
type ManageableProfileKey = 'phones' | 'accounts' | 'addresses' | 'vehicles' | 'properties'

const manageableGroups: Array<{ key: ManageableProfileKey; title: string }> = [
  { key: 'phones', title: '联系电话' },
  { key: 'accounts', title: '银行账号' },
  { key: 'addresses', title: '关联地址' },
  { key: 'vehicles', title: '关联车辆' },
  { key: 'properties', title: '关联房产' },
]

const props = defineProps<{
  visible: boolean;
  profile: any;
}>()

defineEmits(['update:visible', 'unlink'])

const getProfileItems = (key: ManageableProfileKey) => {
  const items = props.profile?.[key]
  return Array.isArray(items) ? items : []
}
</script>
