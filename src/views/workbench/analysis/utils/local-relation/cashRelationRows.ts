import {
  buildNearbyCombinations,
  canTransferMatchCashSubject,
  findAmountCombinations,
  findCashSubjectIdsAllowedByTransfers,
  groupEventsBySubject,
  isWithinCashWindow,
  makeCashRelationRow,
  type RelationEvent,
  type TransactionRecord
} from '../transactionRelations'
import { collectCashWithdrawalRelationEvents } from './cashRelationEvents'
import type { CashRelationBuildOptions } from './types'

export function buildCashWithdrawalRelationRows(
  rows: TransactionRecord[],
  cardOwnerMap: Map<string, any>,
  nameOwnerMap: Map<string, any>,
  options: CashRelationBuildOptions = {}
) {
  const tolerance = Math.max(0, Number(options.amountTolerance || 0))
  const cashWindowOptions = {
    windowMode: options.windowMode,
    windowHours: options.windowHours,
    amountTolerance: tolerance
  }
  const enableCombination = options.enableCombination !== false
  const maxRows = Math.max(1, Number(options.maxRows || 500))
  const { transferEvents, cashEvents } = collectCashWithdrawalRelationEvents(
    rows,
    cardOwnerMap,
    nameOwnerMap,
    options.confidenceLevels
  )
  const resultRows: any[] = []
  const relationKeys = new Set<string>()

  const pushRelation = (
    relationType: string,
    transferItems: RelationEvent[],
    cashItems: RelationEvent[],
    extraReasons: string[] = []
  ) => {
    if (resultRows.length >= maxRows) return

    const transferIds = transferItems.map((event) => event.tx.id).join(',')
    const cashIds = cashItems.map((event) => event.tx.id).join(',')
    const relationKey = `${relationType}|${transferIds}|${cashIds}`
    if (relationKeys.has(relationKey)) return

    const transferAmount = transferItems.reduce((sum, event) => sum + event.amount, 0)
    const cashAmount = cashItems.reduce((sum, event) => sum + event.amount, 0)
    if (Math.abs(transferAmount - cashAmount) > tolerance) return

    relationKeys.add(relationKey)
    const strongestCash = cashItems.slice().sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0]
    resultRows.push(makeCashRelationRow({
      index: resultRows.length + 1,
      relationType,
      transferEvents: transferItems,
      cashEvents: cashItems,
      confidence: strongestCash?.confidence || 'medium',
      reasons: [
        ...transferItems.flatMap((event) => event.reasons || []),
        ...cashItems.flatMap((event) => event.reasons || []),
        ...extraReasons
      ]
    }, cashWindowOptions))
  }

  transferEvents.forEach((transfer) => {
    const cashCandidates = cashEvents
      .filter((cash) => cash.tx.id !== transfer.tx.id)
      .filter((cash) => canTransferMatchCashSubject(transfer, cash.subject.id))
      .filter((cash) => isWithinCashWindow(transfer.timestamp, cash.timestamp, cashWindowOptions))
      .sort((a, b) => Math.abs(a.timestamp - transfer.timestamp) - Math.abs(b.timestamp - transfer.timestamp))

    cashCandidates.forEach((cash) => {
      pushRelation('单笔转出-单笔取现', [transfer], [cash], ['金额近似匹配', '时间窗口命中'])
    })

    if (enableCombination) {
      findAmountCombinations(cashCandidates, transfer.amount, tolerance).forEach((combo) => {
        pushRelation('单笔转出-多笔取现', [transfer], combo, ['组合金额近似匹配', '时间窗口命中'])
      })
    }
  })

  if (enableCombination) {
    cashEvents.forEach((cash) => {
      const transferCandidates = transferEvents
        .filter((transfer) => transfer.tx.id !== cash.tx.id)
        .filter((transfer) => canTransferMatchCashSubject(transfer, cash.subject.id))
        .filter((transfer) => isWithinCashWindow(transfer.timestamp, cash.timestamp, cashWindowOptions))
        .sort((a, b) => Math.abs(a.timestamp - cash.timestamp) - Math.abs(b.timestamp - cash.timestamp))

      findAmountCombinations(transferCandidates, cash.amount, tolerance).forEach((combo) => {
        pushRelation('多笔转出-单笔取现', combo, [cash], ['组合金额近似匹配', '时间窗口命中'])
      })
    })

    const cashBySubject = groupEventsBySubject(cashEvents)
    transferEvents.forEach((anchorTransfer) => {
      buildNearbyCombinations(anchorTransfer, transferEvents, {
        maxItems: 7,
        maxSize: 3,
        maxResults: 8,
        windowHours: options.windowHours
      })
        .forEach((transferCombo) => {
          const transferAmount = transferCombo.reduce((sum, event) => sum + event.amount, 0)
          const allowedSubjectIds = findCashSubjectIdsAllowedByTransfers(transferCombo)

          Object.entries(cashBySubject).forEach(([cashSubjectId, subjectCashEvents]) => {
            if (allowedSubjectIds && !allowedSubjectIds.has(cashSubjectId)) return
            if (!transferCombo.every((transfer) => canTransferMatchCashSubject(transfer, cashSubjectId))) return

            const cashCandidates = subjectCashEvents
              .filter((cash) => transferCombo.some((transfer) => isWithinCashWindow(transfer.timestamp, cash.timestamp, cashWindowOptions)))
              .sort((a, b) => Math.min(...transferCombo.map((transfer) => Math.abs(a.timestamp - transfer.timestamp)))
                - Math.min(...transferCombo.map((transfer) => Math.abs(b.timestamp - transfer.timestamp))))

            findAmountCombinations(cashCandidates, transferAmount, tolerance, 8, 4).forEach((cashCombo) => {
              pushRelation('多笔转出-多笔取现', transferCombo, cashCombo, ['多对多组合金额近似匹配', '时间窗口命中'])
            })
          })
        })
    })
  }

  return resultRows
    .sort((a, b) => b.riskScore - a.riskScore || a.amountDiff - b.amountDiff || a.timeDiffMs - b.timeDiffMs)
    .map((row, index) => ({ ...row, index: index + 1 }))
}
