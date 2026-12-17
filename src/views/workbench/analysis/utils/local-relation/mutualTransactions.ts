import { uniqueValues } from '../analysisFormatters'
import {
  createMutualCell,
  findSubjectByCounterparty,
  getMutualPairKey,
  getTransactionAmount,
  isIncomeTransaction,
  type TransactionRecord
} from '../transactionRelations'

export function buildMutualTransactionMatrix(
  rows: TransactionRecord[],
  cardOwnerMap: Map<string, any>,
  nameOwnerMap: Map<string, any>,
  minDegree: number | string = 1
) {
  const pairMatrix: Record<string, ReturnType<typeof createMutualCell>> = {}

  rows.forEach((tx) => {
    const sourceCard = String(tx.card_number || tx.account || '').trim()
    const sourceSubject = cardOwnerMap.get(sourceCard)
    const targetSubject = findSubjectByCounterparty(tx, cardOwnerMap, nameOwnerMap)

    if (!sourceSubject || !targetSubject) return
    if (String(sourceSubject.id) === String(targetSubject.id)) return

    const key = getMutualPairKey(sourceSubject, targetSubject)
    if (!pairMatrix[key]) pairMatrix[key] = createMutualCell()

    const cell = pairMatrix[key]
    cell.count += 1
    if (tx.id !== undefined && tx.id !== null) {
      cell.rowIds.push(tx.id)
    }

    const amount = getTransactionAmount(tx)
    if (isIncomeTransaction(tx)) {
      cell.inAmount += amount
    } else {
      cell.outAmount += amount
    }
  })

  const threshold = Math.max(1, Number(minDegree || 1))
  const matrix: Record<string, ReturnType<typeof createMutualCell>> = {}
  Object.entries(pairMatrix).forEach(([key, cell]) => {
    if (cell.count < threshold) return

    const [leftId, rightId] = key.split('|')
    cell.rowIds = uniqueValues(cell.rowIds)
    matrix[`${leftId}|${rightId}`] = cell
    matrix[`${rightId}|${leftId}`] = cell
  })

  return matrix
}
