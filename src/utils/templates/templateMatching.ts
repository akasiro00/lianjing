import { logger } from '../logger'
import { isHeaderToFieldTemplate } from './templateIds'
import type { Template, TemplateDetectionResult } from './types'

interface TemplateCandidate {
  template: Template
  matchCount: number
  percentage: number
  createTime: number
}

const normalizeHeaders = (headers: string[]) => {
  return headers.map((header) => String(header).trim().toLowerCase())
}

const isHeaderMatched = (normalizedHeaders: string[], expectedHeader: string) => {
  const normalizedExpected = expectedHeader.trim().toLowerCase()
  return normalizedHeaders.includes(normalizedExpected) || normalizedHeaders.some((header) => header.includes(normalizedExpected))
}

function countDetectionMatches(template: Template, normalizedHeaders: string[]) {
  let matchCount = 0
  const mappings = template.mappings || {}

  Object.entries(mappings).forEach(([header, mappedValue]) => {
    const expectedHeaders = isHeaderToFieldTemplate(template)
      ? [header]
      : Array.isArray(mappedValue) ? mappedValue : [mappedValue]

    if (expectedHeaders.some(expectedHeader => (
      typeof expectedHeader === 'string'
      && expectedHeader.length > 0
      && isHeaderMatched(normalizedHeaders, expectedHeader)
    ))) {
      matchCount++
    }
  })

  return matchCount
}

function sortCandidates(candidates: TemplateCandidate[]) {
  candidates.sort((a, b) => {
    if (Math.abs(b.percentage - a.percentage) > 1) {
      return b.percentage - a.percentage
    }
    if (b.matchCount !== a.matchCount) {
      return b.matchCount - a.matchCount
    }
    return b.createTime - a.createTime
  })
}

function hasTiedBestCandidate(candidates: TemplateCandidate[]) {
  const [best, second] = candidates
  return Boolean(second
    && best.matchCount === second.matchCount
    && Math.abs(best.percentage - second.percentage) <= 1)
}

export function findBestTemplateForDataType(
  templates: Template[],
  dataType: string,
  headers: string[]
) {
  const candidates = templates.filter((template) => template.dataType === dataType)
  if (candidates.length === 0) return null

  const normalizedHeaders = normalizeHeaders(headers)
  const ranked = candidates.map((template): TemplateCandidate => {
    const totalFields = Object.keys(template.mappings || {}).length
    const matchCount = countDetectionMatches(template, normalizedHeaders)
    return {
      template,
      matchCount,
      percentage: totalFields > 0 ? (matchCount / totalFields) * 100 : 0,
      createTime: template.createTime ? new Date(template.createTime).getTime() : 0
    }
  }).filter(candidate => candidate.matchCount >= 2)

  if (ranked.length === 0) return null
  sortCandidates(ranked)
  return hasTiedBestCandidate(ranked) ? null : ranked[0].template
}

export function detectTypeAndTemplate(
  templates: Template[],
  headers: string[]
): TemplateDetectionResult | null {
  const normalizedHeaders = normalizeHeaders(headers)
  const candidates: TemplateCandidate[] = []

  templates.forEach((template) => {
    const totalFields = Object.keys(template.mappings || {}).length
    if (totalFields === 0) return

    const matchCount = countDetectionMatches(template, normalizedHeaders)
    if (matchCount < 2) return

    candidates.push({
      template,
      matchCount,
      percentage: (matchCount / totalFields) * 100,
      createTime: template.createTime ? new Date(template.createTime).getTime() : 0
    })
  })

  if (candidates.length === 0) return null

  sortCandidates(candidates)
  if (hasTiedBestCandidate(candidates)) return null

  const bestMatch = candidates[0].template
  logger.debug('[TemplateManager] Auto-selected:', bestMatch.name, 'Score:', `${candidates[0].percentage.toFixed(1)}%`)

  return {
    type: bestMatch.dataType,
    template: bestMatch
  }
}
