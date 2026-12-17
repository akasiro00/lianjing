<template>
  <el-container class="app-container">
    <el-header class="app-header" v-if="showHeader">
      <div class="header-left">
        <div class="logo-area">
          <el-icon :size="24" class="logo-icon"><DataAnalysis /></el-icon>
          <span class="app-title">廉镜系统</span>
        </div>
        
        <!-- 顶部导航菜单 -->
        <el-menu
          :default-active="activeMenu"
          mode="horizontal"
          :ellipsis="false"
          router
          class="horizontal-menu"
        >
          <el-menu-item index="/cases">
            <el-icon><Folder /></el-icon>
            <span>案件管理</span>
          </el-menu-item>
          <el-menu-item index="/templates">
            <el-icon><Document /></el-icon>
            <span>模板管理</span>
          </el-menu-item>
          <el-sub-menu index="basic">
            <template #title>
              <el-icon><Setting /></el-icon>
              <span>系统设置</span>
            </template>
            <el-menu-item index="/settings/storage">存储管理</el-menu-item>
            <el-menu-item index="/settings/logs">系统日志</el-menu-item>
            <el-menu-item index="/settings/schema">数据类型</el-menu-item>
            <el-menu-item index="/settings/field-mapping">字典映射</el-menu-item>
            <el-menu-item index="/settings/passwords">密码管理</el-menu-item>
            <el-menu-item index="/settings/config">配置管理</el-menu-item>
          </el-sub-menu>
        </el-menu>
      </div>
      <div class="header-right">
        <!-- Dark Mode Toggle -->
        <el-button @click="toggleTheme" circle :title="`当前模式: ${currentThemeLabel} (点击切换)`">
             <template #icon>
                <el-icon v-if="currentTheme === 'light'"><Sunny /></el-icon>
                <el-icon v-else-if="currentTheme === 'dark'"><Moon /></el-icon>
                <el-icon v-else><Sunrise /></el-icon>
             </template>
        </el-button>
      </div>
    </el-header>
    
    <el-main class="app-main" :class="{ 'no-header': !showHeader }">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </el-main>

    <!-- 全局任务进度对话框 -->
    <TaskProgressDialog />
  </el-container>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useTheme } from '@/utils/theme'
import { DataAnalysis, Folder, Document, Setting, Sunny, Moon, Sunrise } from '@element-plus/icons-vue'
import TaskProgressDialog from '@/components/common/TaskProgressDialog.vue'

const route = useRoute()
const activeMenu = computed(() => route.path)
const showHeader = computed(() => !route.path.startsWith('/workbench'))

const { currentTheme, toggleTheme, initTheme } = useTheme()

const currentThemeLabel = computed(() => {
    switch(currentTheme.value) {
        case 'dark': return '深色模式';
        case 'light': return '浅色模式';
        case 'bright': return '亮色模式';
        default: return '未知';
    }
})

onMounted(() => {
  initTheme()
})
</script>
