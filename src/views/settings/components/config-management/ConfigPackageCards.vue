<template>
  <div class="flex flex-col gap-4 max-w-3xl mx-auto mt-4">
    <el-alert
      title="配置包管理"
      description="可将当前配置导出为备份，也可以从配置包恢复字段映射、图标、AI 模板、分析方案、导入模板和银行流水适配器。"
      type="success"
      :closable="false"
      show-icon
    />

    <section class="border border-gray-200 rounded bg-white p-5">
      <div class="font-bold mb-3">导出配置</div>
      <div class="flex items-center justify-between gap-6">
        <div class="text-gray-600">
          将当前自定义配置打包为 ZIP 文件，可按需选择导出类别。
          <ul class="list-disc list-inside mt-2 text-sm text-gray-500">
            <li>支持只导出指定配置类别，例如分析方案或导入模板。</li>
            <li>生成的配置包可用于备份、迁移或团队共享。</li>
          </ul>
        </div>
        <el-button type="primary" size="large" @click="$emit('open-export')">
          <el-icon><Download /></el-icon>
          导出配置包
        </el-button>
      </div>
    </section>

    <section class="border border-gray-200 rounded bg-white p-5">
      <div class="font-bold text-red-600 mb-3">导入配置</div>
      <div class="flex items-center justify-between gap-6">
        <div class="text-gray-600">
          从 ZIP 配置包恢复配置。
          <p class="text-red-500 text-sm mt-2 font-bold">
            <el-icon><Warning /></el-icon>
            导入将覆盖当前同名配置项。
          </p>
          <ul class="list-disc list-inside mt-1 text-sm text-gray-500">
            <li>系统会先检查配置包内容，再由你选择具体导入类别。</li>
            <li>格式错误或被篡改的文件会被拒绝。</li>
          </ul>
        </div>
        <el-button type="warning" size="large" @click="$emit('open-import')">
          <el-icon><Upload /></el-icon>
          导入配置包
        </el-button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Download, Upload, Warning } from '@element-plus/icons-vue'

defineEmits(['open-export', 'open-import'])
</script>
