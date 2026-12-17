<template>
  <aside class="subject-panel" :class="{ collapsed: collapsedModel }">
    <button
      type="button"
      class="column-collapse-btn subject-collapse"
      :title="collapsedModel ? '展开对象列表' : '收起对象列表'"
      @click="collapsedModel = !collapsedModel"
    >
      <el-icon>
        <ArrowRight v-if="collapsedModel" />
        <ArrowLeft v-else />
      </el-icon>
    </button>

    <template v-if="!collapsedModel">
      <div class="panel-title-row">
        <div>
          <h2>对象列表</h2>
          <p>支持多选对象，展开查看名下银行卡</p>
        </div>
        <el-button
          :icon="Refresh"
          circle
          size="small"
          title="重新提取对象"
          :loading="loading"
          @click="$emit('refresh')"
        />
      </div>

      <div class="subject-tools">
        <el-input
          v-model="keywordModel"
          clearable
          size="small"
          placeholder="姓名、证件号、卡号"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <div class="subject-actions">
          <el-button size="small" @click="$emit('select-all')">全选</el-button>
          <el-button size="small" @click="$emit('clear-subjects')">清空</el-button>
        </div>
      </div>

      <div class="subject-list">
        <div
          v-for="node in nodes"
          :key="node.id"
          class="subject-node"
          :class="{ selected: isSubjectSelected(node.id) }"
        >
          <div class="subject-row" @click="toggleSubject(node.id)">
            <button
              class="expand-toggle"
              :class="{ empty: node.bankCards.length === 0 }"
              :disabled="node.bankCards.length === 0"
              :title="node.bankCards.length ? '展开银行卡' : '暂无银行卡'"
              @click.stop="toggleSubjectExpand(node.id)"
            >
              <el-icon v-if="isSubjectExpanded(node.id)"><Minus /></el-icon>
              <el-icon v-else><Plus /></el-icon>
            </button>

            <el-checkbox
              :model-value="isSubjectSelected(node.id)"
              @click.stop
              @change="(checked) => toggleSubject(node.id, checked)"
            />

            <el-icon class="subject-icon">
              <OfficeBuilding v-if="node.type === 'company'" />
              <User v-else />
            </el-icon>

            <div class="subject-summary">
              <div class="subject-name" :title="node.name">{{ node.name }}</div>
              <div class="subject-subline">
                <span :title="node.idCard || '无证件号'">{{ node.idCard || '无证件号' }}</span>
                <span>{{ node.bankCards.length }} 张卡</span>
              </div>
            </div>
          </div>

          <div v-if="isSubjectExpanded(node.id)" class="bank-card-list">
            <button
              v-for="card in node.bankCards"
              :key="`${node.id}-${card}`"
              class="bank-card-item"
              :class="{ active: isBankCardSelected(card) }"
              :title="card"
              @click="toggleBankCardSelection(card, node.id)"
            >
              <span class="card-check" :class="{ checked: isBankCardSelected(card) }"></span>
              <el-icon><CreditCard /></el-icon>
              <span>{{ card }}</span>
            </button>

            <div v-if="node.bankCards.length === 0" class="empty-cards">暂无银行卡</div>
          </div>
        </div>

        <el-empty
          v-if="!loading && nodes.length === 0"
          description="暂无对象"
          :image-size="90"
        />
      </div>

      <div v-if="selectedCardCount > 0" class="active-card-bar">
        <span>已选银行卡：{{ selectedCardCount }} 张</span>
        <el-button link type="primary" @click="$emit('clear-bank-cards')">
          查看所选对象全部银行卡
        </el-button>
      </div>
    </template>

    <div v-else class="collapsed-column-label subject">对象列表</div>
  </aside>
</template>

<script setup>
import {
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Minus,
  OfficeBuilding,
  Plus,
  Refresh,
  Search,
  User
} from '@element-plus/icons-vue'

import { usePanelModel } from '../composables/usePanelModel'

const props = defineProps({
  collapsed: {
    type: Boolean,
    default: false
  },
  keyword: {
    type: String,
    default: ''
  },
  nodes: {
    type: Array,
    default: () => []
  },
  selectedCardCount: {
    type: Number,
    default: 0
  },
  loading: {
    type: Boolean,
    default: false
  },
  isSubjectSelected: {
    type: Function,
    default: () => false
  },
  isSubjectExpanded: {
    type: Function,
    default: () => false
  },
  isBankCardSelected: {
    type: Function,
    default: () => false
  },
  toggleSubjectExpand: {
    type: Function,
    default: () => {}
  },
  toggleSubject: {
    type: Function,
    default: () => {}
  },
  toggleBankCardSelection: {
    type: Function,
    default: () => {}
  }
})

const emit = defineEmits([
  'update:collapsed',
  'update:keyword',
  'refresh',
  'select-all',
  'clear-subjects',
  'clear-bank-cards'
])

const collapsedModel = usePanelModel(props, emit, 'collapsed')
const keywordModel = usePanelModel(props, emit, 'keyword')
</script>
