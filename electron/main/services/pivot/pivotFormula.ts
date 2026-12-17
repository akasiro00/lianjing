import { assertAllowedPivotFields } from './pivotFieldGuard'

export function parsePivotCustomFormula(
  formula: string,
  defaultField: string,
  allowedFields: Set<string>
): string {
  const parsed = formula.replace(/\{field\}/g, defaultField)

  const fieldRefs = Array.from(parsed.matchAll(/\b(?:SUM|COUNT|AVG|MAX|MIN)\(\s*([a-zA-Z_][a-zA-Z0-9_]*|\*)\s*\)/gi))
    .map((match) => match[1])
    .filter((field) => field !== '*')

  assertAllowedPivotFields(fieldRefs, allowedFields, '自定义公式')

  const cleanFormula = parsed.replace(/SUM\(\s*\w+\s*\)/gi, '')
    .replace(/COUNT\(\s*\*\s*\)/gi, '')
    .replace(/COUNT\(\s*\w+\s*\)/gi, '')
    .replace(/AVG\(\s*\w+\s*\)/gi, '')
    .replace(/MAX\(\s*\w+\s*\)/gi, '')
    .replace(/MIN\(\s*\w+\s*\)/gi, '')
    .replace(/[\d\s+\-*/().]/g, '')

  if (cleanFormula.trim().length > 0) {
    console.warn('自定义公式包含潜在不安全字符:', cleanFormula)
    throw new Error('自定义公式包含不支持的字符或表达式')
  }

  return parsed
}
