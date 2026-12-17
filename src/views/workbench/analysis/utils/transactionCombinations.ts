import type { TransactionRecord } from './transactionCore'

interface NearbyCombinationOptions {
  maxItems?: number
  maxSize?: number
  maxResults?: number
  windowHours?: number | string
}

export const findAmountCombinations = <T extends { amount: number }>(
  events: T[],
  targetAmount: number,
  tolerance: number,
  maxItems = 8,
  maxResults = 5,
): T[][] => {
  const candidates = events
    .slice()
    .sort((a, b) => Math.abs(a.amount - targetAmount) - Math.abs(b.amount - targetAmount))
    .slice(0, maxItems)
  const results: T[][] = []

  const walk = (startIndex: number, selected: T[], sum: number) => {
    if (results.length >= maxResults) return
    if (selected.length > 1 && Math.abs(sum - targetAmount) <= tolerance) {
      results.push([...selected])
      return
    }
    if (sum > targetAmount + tolerance) return

    for (let i = startIndex; i < candidates.length; i += 1) {
      selected.push(candidates[i])
      walk(i + 1, selected, sum + candidates[i].amount)
      selected.pop()
    }
  }

  walk(0, [], 0)
  return results
}

export const buildNearbyCombinations = <T extends { tx: TransactionRecord; timestamp: number }>(
  anchor: T,
  events: T[],
  options: NearbyCombinationOptions = {},
): T[][] => {
  const maxItems = options.maxItems || 8
  const maxSize = options.maxSize || 3
  const maxResults = options.maxResults || 8
  const windowMs = Math.max(1, Number(options.windowHours || 24)) * 60 * 60 * 1000
  const candidates = events
    .filter(event => event.tx.id !== anchor.tx.id)
    .filter(event => Math.abs(event.timestamp - anchor.timestamp) <= windowMs)
    .sort((a, b) => Math.abs(a.timestamp - anchor.timestamp) - Math.abs(b.timestamp - anchor.timestamp))
    .slice(0, maxItems)
  const results: T[][] = []

  const walk = (startIndex: number, selected: T[]) => {
    if (results.length >= maxResults) return
    if (selected.length >= 2) results.push([...selected])
    if (selected.length >= maxSize) return

    for (let i = startIndex; i < candidates.length; i += 1) {
      selected.push(candidates[i])
      walk(i + 1, selected)
      selected.pop()
    }
  }

  walk(0, [anchor])
  return results
}

export const groupEventsBySubject = <T extends { subject: { id: any } }>(events: T[]): Record<string, T[]> => {
  return events.reduce<Record<string, T[]>>((groups, event) => {
    const key = String(event.subject.id)
    if (!groups[key]) groups[key] = []
    groups[key].push(event)
    return groups
  }, {})
}

