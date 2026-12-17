<template>
  <PendingStatementPanel
    v-if="active.pendingStatement"
    :keywords="dedicated.pendingStatement.keywords.value"
    :min-count="dedicated.pendingStatement.minCount.value"
    :min-amount="dedicated.pendingStatement.minAmount.value"
    :page="dedicated.pendingStatement.page.value"
    :page-size="dedicated.inlineResultPageSize.value"
    :rows="dedicated.pendingStatement.rows"
    :loading="dedicated.pendingStatement.loading"
    @update:keywords="dedicated.pendingStatement.keywords.value = $event"
    @update:min-count="dedicated.pendingStatement.minCount.value = $event"
    @update:min-amount="dedicated.pendingStatement.minAmount.value = $event"
    @update:page="dedicated.pendingStatement.page.value = $event"
    @update:page-size="dedicated.inlineResultPageSize.value = $event"
    @run="dedicated.pendingStatement.onRun"
    @open-detail="dedicated.pendingStatement.onOpenDetail"
  />

  <CommonTransactionFeaturePanel
    v-else-if="active.commonTransactionFeature"
    :dimension="dedicated.commonFeature.dimension.value"
    :field="dedicated.commonFeature.field.value"
    :min-degree="dedicated.commonFeature.minDegree.value"
    :rows="dedicated.commonFeature.rows"
    :max-degree="dedicated.commonFeature.maxDegree"
    :loading="dedicated.commonFeature.loading"
    @update:dimension="dedicated.commonFeature.dimension.value = $event"
    @update:field="dedicated.commonFeature.field.value = $event"
    @update:min-degree="dedicated.commonFeature.minDegree.value = $event"
    @run="dedicated.commonFeature.onRun"
    @open-detail="dedicated.commonFeature.onOpenDetail"
  />

  <MutualTransactionPanel
    v-else-if="active.mutualTransaction"
    :min-degree="dedicated.mutualTransaction.minDegree.value"
    :subjects="dedicated.mutualTransaction.subjects"
    :rows="dedicated.mutualTransaction.rows"
    :loading="dedicated.mutualTransaction.loading"
    @update:min-degree="dedicated.mutualTransaction.minDegree.value = $event"
    @run="dedicated.mutualTransaction.onRun"
    @open-detail="dedicated.mutualTransaction.onOpenDetail"
  />

  <CashWithdrawalRelationPanel
    v-else-if="active.cashWithdrawalRelation"
    :window-mode="dedicated.cashRelation.windowMode.value"
    :window-hours="dedicated.cashRelation.windowHours.value"
    :amount-tolerance="dedicated.cashRelation.amountTolerance.value"
    :confidence-levels="dedicated.cashRelation.confidenceLevels.value"
    :enable-combination="dedicated.cashRelation.enableCombination.value"
    :page="dedicated.cashRelation.page.value"
    :can-previous="dedicated.cashRelation.canPrevious"
    :can-next="dedicated.cashRelation.canNext"
    :rows="dedicated.cashRelation.rows"
    :loading="dedicated.cashRelation.loading"
    @update:window-mode="dedicated.cashRelation.windowMode.value = $event"
    @update:window-hours="dedicated.cashRelation.windowHours.value = $event"
    @update:amount-tolerance="dedicated.cashRelation.amountTolerance.value = $event"
    @update:confidence-levels="dedicated.cashRelation.confidenceLevels.value = $event"
    @update:enable-combination="dedicated.cashRelation.enableCombination.value = $event"
    @run="dedicated.cashRelation.onRun"
    @previous="dedicated.cashRelation.onPrevious"
    @next="dedicated.cashRelation.onNext"
    @open-detail="dedicated.cashRelation.onOpenDetail"
  />

  <AccountAppearDisappearPanel
    v-else-if="active.accountAppearDisappear"
    :anchor-date="dedicated.accountAppear.anchorDate.value"
    :days-after="dedicated.accountAppear.daysAfter.value"
    :status="dedicated.accountAppear.status.value"
    :min-count="dedicated.accountAppear.minCount.value"
    :min-amount="dedicated.accountAppear.minAmount.value"
    :rows="dedicated.accountAppear.rows"
    :loading="dedicated.accountAppear.loading"
    @update:anchor-date="dedicated.accountAppear.anchorDate.value = $event"
    @update:days-after="dedicated.accountAppear.daysAfter.value = $event"
    @update:status="dedicated.accountAppear.status.value = $event"
    @update:min-count="dedicated.accountAppear.minCount.value = $event"
    @update:min-amount="dedicated.accountAppear.minAmount.value = $event"
    @run="dedicated.accountAppear.onRun"
    @open-detail="dedicated.accountAppear.onOpenDetail"
  />

  <ShortTimeIncomeExpensePanel
    v-else-if="active.shortTimeIncomeExpense"
    :window-hours="dedicated.shortTime.windowHours.value"
    :min-amount="dedicated.shortTime.minAmount.value"
    :amount-tolerance="dedicated.shortTime.amountTolerance.value"
    :min-ratio="dedicated.shortTime.minRatio.value"
    :max-ratio="dedicated.shortTime.maxRatio.value"
    :rows="dedicated.shortTime.rows"
    :loading="dedicated.shortTime.loading"
    @update:window-hours="dedicated.shortTime.windowHours.value = $event"
    @update:min-amount="dedicated.shortTime.minAmount.value = $event"
    @update:amount-tolerance="dedicated.shortTime.amountTolerance.value = $event"
    @update:min-ratio="dedicated.shortTime.minRatio.value = $event"
    @update:max-ratio="dedicated.shortTime.maxRatio.value = $event"
    @run="dedicated.shortTime.onRun"
    @open-detail="dedicated.shortTime.onOpenDetail"
  />
</template>

<script setup>
import { defineAsyncComponent } from 'vue'

const AccountAppearDisappearPanel = defineAsyncComponent(() => import('./AccountAppearDisappearPanel.vue'))
const CashWithdrawalRelationPanel = defineAsyncComponent(() => import('./CashWithdrawalRelationPanel.vue'))
const CommonTransactionFeaturePanel = defineAsyncComponent(() => import('./CommonTransactionFeaturePanel.vue'))
const MutualTransactionPanel = defineAsyncComponent(() => import('./MutualTransactionPanel.vue'))
const PendingStatementPanel = defineAsyncComponent(() => import('./PendingStatementPanel.vue'))
const ShortTimeIncomeExpensePanel = defineAsyncComponent(() => import('./ShortTimeIncomeExpensePanel.vue'))

defineProps({
  active: {
    type: Object,
    required: true
  },
  dedicated: {
    type: Object,
    required: true
  }
})
</script>
