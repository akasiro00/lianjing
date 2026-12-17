import { uniqueValues } from './analysisFormatters'
import {
  formatDateTime,
  formatTimeDiff,
  getCounterpartyIdentity,
  getTransactionAmount,
  getTransactionText,
  getTxCardText,
  getTxOpponentText,
  getTxSubjectText,
  isCounterpartyEmpty,
  isOutTransaction,
  textIncludesAny,
  type CashWindowOptions,
  type RelationEvent,
  type TransactionRecord,
} from './transactionCore'

interface CashRelationRowPayload {
  index: number
  relationType: string
  transferEvents: RelationEvent[]
  cashEvents: RelationEvent[]
  confidence: string
  reasons: string[]
}

export const getCashConfidenceLabel = (level: string): string => {
  const labels: Record<string, string> = { high: '高', medium: '中', low: '低' }
  return labels[level] || level || '-'
}

export const getCashConfidenceTagType = (level: string): string => {
  if (level === 'high') return 'danger'
  if (level === 'medium') return 'warning'
  return 'info'
}

export const getCashConfidenceLevel = (score: number): string => {
  if (score >= 80) return 'high'
  if (score >= 55) return 'medium'
  return 'low'
}

export const detectCashWithdrawal = (tx: TransactionRecord) => {
  if (!isOutTransaction(tx)) {
    return { isCash: false, score: 0, confidence: 'low', reasons: ['非支出方向'] }
  }

  const text = getTransactionText(tx)
  const reasons: string[] = []
  let score = 0

  const strongKeywords = ['取现', '现金支取', '现金取款', '支取现金', 'ATM取款', 'ATM取现', '柜面取现', '现支', '现金业务']
  const mediumKeywords = ['ATM', '自助设备', '自动柜员', '柜台', '柜面', '网点']
  const excludeKeywords = ['POS', '消费', '扫码', '转账', '代付', '还款', '手续费', '网上银行', '快捷支付', '支付宝', '微信', '财付通', '证券', '基金', '理财']

  if (textIncludesAny(text, excludeKeywords)) {
    return { isCash: false, score: 0, confidence: 'low', reasons: ['命中非取现排除词'] }
  }

  if (textIncludesAny(text, strongKeywords)) {
    score += 70
    reasons.push('命中高置信取现关键词')
  }

  if (textIncludesAny(text, mediumKeywords)) {
    score += 35
    reasons.push('命中ATM/柜面/网点等渠道特征')
  }

  if (isCounterpartyEmpty(tx)) {
    score += 15
    reasons.push('对方账户信息为空')
  }

  if (getTransactionAmount(tx) > 0) {
    score += 10
    reasons.push('存在有效支出金额')
  }

  const confidence = getCashConfidenceLevel(score)
  return {
    isCash: score >= 45,
    score,
    confidence,
    reasons: reasons.length ? reasons : ['支出方向但取现特征较弱'],
  }
}

export const makeCashRelationRow = (payload: CashRelationRowPayload, options: CashWindowOptions = {}) => {
  const {
    index,
    relationType,
    transferEvents,
    cashEvents,
    confidence,
    reasons,
  } = payload

  const firstTransfer = transferEvents[0]
  const firstCash = cashEvents[0]
  const transferAmount = transferEvents.reduce((sum, event) => sum + event.amount, 0)
  const cashAmount = cashEvents.reduce((sum, event) => sum + event.amount, 0)
  const transferTs = firstTransfer?.timestamp || 0
  const cashTs = firstCash?.timestamp || 0
  const amountDiff = Math.abs(transferAmount - cashAmount)
  const timeDiffMs = transferTs && cashTs ? Math.abs(cashTs - transferTs) : Number.MAX_SAFE_INTEGER
  const confidenceScoreMap: Record<string, number> = { high: 30, medium: 18, low: 8 }
  const cashScore = Math.max(...cashEvents.map(event => confidenceScoreMap[event.confidence || ''] || 0), 0)
  const amountTolerance = Math.max(1, Number(options.amountTolerance || 1))
  const amountScore = Math.max(0, 30 - Math.min(30, amountDiff / amountTolerance * 30))
  const windowMs = options.windowMode === 'same_day'
    ? 24 * 60 * 60 * 1000
    : Number(options.windowHours || 24) * 60 * 60 * 1000
  const timeScore = Number.isFinite(timeDiffMs)
    ? Math.max(0, 25 - Math.min(25, timeDiffMs / Math.max(1, windowMs) * 25))
    : 0
  const directCounterpartyScore = transferEvents.some(event => !event.counterpartyUnknown) ? 10 : 0
  const comboPenalty = transferEvents.length + cashEvents.length > 2 ? 5 : 0
  const riskScore = Math.max(0, Math.min(100, Math.round(cashScore + amountScore + timeScore + directCounterpartyScore - comboPenalty)))
  const txIds = uniqueValues([
    ...transferEvents.map(event => event.tx.id),
    ...cashEvents.map(event => event.tx.id),
  ].filter(id => id !== undefined && id !== null))

  return {
    index,
    relationType,
    transferEvents,
    cashEvents,
    transferAmount,
    cashAmount,
    amountDiff,
    transferSubjectText: transferEvents.map(getTxSubjectText).join(' + '),
    transferCardText: transferEvents.map(getTxCardText).join(' / '),
    transferTimeText: transferEvents.map(event => formatDateTime(event.timestamp)).join(' / '),
    transferOpponentText: transferEvents.map(event => getTxOpponentText(event.tx)).join(' / '),
    cashSubjectText: cashEvents.map(getTxSubjectText).join(' + '),
    cashCardText: cashEvents.map(getTxCardText).join(' / '),
    cashTimeText: cashEvents.map(event => formatDateTime(event.timestamp)).join(' / '),
    timeDiffMs,
    timeDiffText: formatTimeDiff(transferTs, cashTs),
    confidence,
    riskScore,
    reasonText: uniqueValues(reasons).join('；'),
    rowIds: txIds,
  }
}

export const findSubjectByCounterparty = (
  tx: TransactionRecord,
  cardOwnerMap: Map<string, any>,
  nameOwnerMap: Map<string, any>,
) => {
  const { cards, names } = getCounterpartyIdentity(tx)

  for (const card of cards) {
    const subject = cardOwnerMap.get(card)
    if (subject) return subject
  }

  for (const name of names) {
    const subject = nameOwnerMap.get(name)
    if (subject) return subject
  }

  return null
}

export const canTransferMatchCashSubject = (transfer: RelationEvent, cashSubjectId: any): boolean => {
  return Boolean(transfer.counterpartyUnknown)
    || String(cashSubjectId) === String(transfer.matchedCounterpartySubject?.id)
}

export const findCashSubjectIdsAllowedByTransfers = (transfers: RelationEvent[]): Set<string> | null => {
  const knownTargetIds = uniqueValues(
    transfers
      .filter(transfer => !transfer.counterpartyUnknown && transfer.matchedCounterpartySubject)
      .map(transfer => transfer.matchedCounterpartySubject.id),
  )

  return knownTargetIds.length === 1 ? new Set(knownTargetIds) : null
}

