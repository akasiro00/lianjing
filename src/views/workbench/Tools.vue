<template>
  <div class="tools-container">
    <Sidebar
      title="辅助工具"
      :items="sidebarItems"
      :current-type="activeTool"
      @select="activeTool = $event"
    />

    <main class="tools-main">
      <div class="tool-header">
        <h2>{{ currentTool.label }}</h2>
        <p class="tool-desc">{{ currentTool.description }}</p>
      </div>

      <div class="tool-content">
        <TimestampToolPanel
          v-if="activeTool === 'timestamp'"
          v-model:timestamp="tsInput"
          v-model:date-time="dateInput"
          :timestamp-result="tsResult"
          :date-result="dateResult"
          @convert-timestamp="convertTs"
          @convert-date="convertDate"
          @use-current-timestamp="setCurrentTimestamp"
          @use-current-date="setCurrentDate"
        />

        <HashToolPanel
          v-else-if="activeTool === 'hash'"
          v-model:input="hashInput"
          :md5="md5Result"
          :sha1="sha1Result"
          :sha256="sha256Result"
          @copy="copyText"
        />

        <Base64ToolPanel
          v-else-if="activeTool === 'base64'"
          v-model:text="base64Text"
          v-model:code="base64Code"
          @encode="toBase64"
          @decode="fromBase64"
        />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import Sidebar from '@/components/Sidebar.vue'
import Base64ToolPanel from './tools/Base64ToolPanel.vue'
import HashToolPanel from './tools/HashToolPanel.vue'
import TimestampToolPanel from './tools/TimestampToolPanel.vue'
import { useUtilityTools } from './tools/useUtilityTools'

const {
  activeTool,
  currentTool,
  sidebarItems,
  tsInput,
  tsResult,
  dateInput,
  dateResult,
  hashInput,
  md5Result,
  sha1Result,
  sha256Result,
  base64Text,
  base64Code,
  setCurrentTimestamp,
  setCurrentDate,
  convertTs,
  convertDate,
  toBase64,
  fromBase64,
  copyText
} = useUtilityTools()
</script>
