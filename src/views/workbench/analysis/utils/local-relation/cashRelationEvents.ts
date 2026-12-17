import {
  detectCashWithdrawal,
  findSubjectByCounterparty,
  getCounterpartyIdentity,
  getTransactionAmount,
  getTransactionTimestamp,
  isOutTransaction,
  type RelationEvent,
  type TransactionRecord
} from '../transactionRelations'
import type { CashRelationEventGroups } from './types'

export function collectCashWithdrawalRelationEvents(
  rows: TransactionRecord[],
  cardOwnerMap: Map<string, any>,
  nameOwnerMap: Map<string, any>,
  confidenceLevels: string[] = ['high', 'medium']
): CashRelationEventGroups {
  const confidenceSet = new Set(confidenceLevels)
  const transferEvents: RelationEvent[] = []
  const cashEvents: RelationEvent[] = []

  rows.forEach((tx) => {
    const card = String(tx.card_number || tx.account || '').trim()
    const subject = cardOwnerMap.get(card)
    if (!subject) return

    const timestamp = getTransactionTimestamp(tx)
    const amount = getTransactionAmount(tx)
    if (!timestamp || amount <= 0) return

    const cashDetection = detectCashWithdrawal(tx)
    if (cashDetection.isCash && confidenceSet.has(cashDetection.confidence)) {
      cashEvents.push({
        tx,
        subject,
        timestamp,
        amount,
        confidence: cashDetection.confidence,
        score: cashDetection.score,
        reasons: cashDetection.reasons
      })
      return
    }

    const counterparty = getCounterpartyIdentity(tx)
    const matchedCounterpartySubject = counterparty.isUnknown
      ? null
      : findSubjectByCounterparty(tx, cardOwnerMap, nameOwnerMap)

    if (isOutTransaction(tx) && !cashDetection.isCash && (counterparty.isUnknown || matchedCounterpartySubject)) {
      transferEvents.push({
        tx,
        subject,
        timestamp,
        amount,
        counterpartyUnknown: counterparty.isUnknown,
        matchedCounterpartySubject,
        confidence: 'medium',
        reasons: [
          '支出转出流水',
          counterparty.isUnknown ? '转出对方未知' : '转出对方匹配已选对象'
        ]
      })
    }
  })

  return {
    transferEvents,
    cashEvents
  }
}
