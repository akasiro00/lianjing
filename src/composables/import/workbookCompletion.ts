import type {
    DataImportCustomValues,
    DataImportRow,
} from '../../../electron/common/types'
import { hasNonEmptyValue } from './importCustomValues'

export type WorkbookSheetRole = 'transaction' | 'account_info' | 'unknown'

export type WorkbookCompletionFieldKey =
    | 'account_name'
    | 'account'
    | 'card_number'
    | 'id_card'
    | 'bank_name'
    | 'open_org_name'

export interface WorkbookCompletionSource {
    sheetName: string;
    label?: string;
}

export interface WorkbookCompletionAssignment {
    sheetRole: WorkbookSheetRole;
    completionValues: DataImportCustomValues;
    completionSources: Record<string, WorkbookCompletionSource>;
}

export interface CompletionPreviewColumn {
    key: string;
    label: string;
    value: unknown;
    source?: WorkbookCompletionSource;
}

export interface WorkbookInspectSheet {
    filePath: string;
    fileName?: string;
    sheetName?: string;
    headers?: string[];
    preview?: DataImportRow[];
    contextRows?: DataImportRow[];
    adapterId?: string;
    recommendedTemplateId?: string;
    isFormStyle?: boolean;
    formData?: DataImportRow | null;
    error?: string;
    errorCode?: 'PASSWORD_REQUIRED';
    triedPasswordCount?: number;
    decrypted?: boolean;
    matchedPasswordName?: string;
    fileSize?: number;
}

interface AccountContext {
    sheet: WorkbookInspectSheet;
    values: Partial<Record<WorkbookCompletionFieldKey, unknown>>;
    sources: Partial<Record<WorkbookCompletionFieldKey, WorkbookCompletionSource>>;
}

const FIELD_LABELS: Record<WorkbookCompletionFieldKey, string> = {
    account_name: '本方户名',
    account: '本方账号',
    card_number: '本方卡号',
    id_card: '证件号码',
    bank_name: '银行名称',
    open_org_name: '开户机构名称',
}

const COMPLETION_FIELD_KEYS: WorkbookCompletionFieldKey[] = [
    'account_name',
    'account',
    'card_number',
    'id_card',
    'bank_name',
    'open_org_name',
]

const REQUIRED_BANK_COMPLETION_KEYS: WorkbookCompletionFieldKey[] = [
    'account_name',
    'account',
    'card_number',
]

const FIELD_ALIASES: Record<WorkbookCompletionFieldKey, string[]> = {
    account_name: ['户名', '账户名称', '账户户名', '客户名称', '姓名', '开户名称', '本方户名'],
    account: ['账号', '账户', '银行账号', '本方账号', '查询账号', '账户账号', '主账号'],
    card_number: ['卡号', '银行卡号', '本方卡号', '账号对应卡号', '交易账号', '借记卡号'],
    id_card: ['证件号码', '证件号', '身份证号', '身份证号码', '客户证件号码'],
    bank_name: ['银行名称', '开户行', '开户银行', '所属银行', '账户银行'],
    open_org_name: ['开户机构', '开户机构名称', '开户网点', '开户支行', '开户行名称'],
}

const TRANSACTION_ALIASES: Record<string, string[]> = {
    transaction_time: ['交易时间', '交易日期', '记账日期', '发生时间', '交易日', '入账时间'],
    amount: ['金额', '交易金额', '发生额', '借方金额', '贷方金额', '收入', '支出', '交易额'],
    balance: ['余额', '账户余额', '交易后余额', '可用余额'],
    opponent_name: ['对方户名', '对方名称', '交易对手', '收款方', '付款方'],
    opponent_account: ['对方账号', '对手账号', '对方账户', '交易对方账号'],
    summary: ['摘要', '备注', '用途', '交易摘要', '附言'],
}

const ACCOUNT_SHEET_NAME_HINTS = ['开户', '账户信息', '客户信息', '基本信息', '账号信息', '账户资料']
const TRANSACTION_SHEET_NAME_HINTS = ['流水', '明细', '交易', '对账单', '收支']
const LABEL_HEADER_ALIASES = ['项目', '字段', '名称', '信息项', '资料项', '内容项']
const VALUE_HEADER_ALIASES = ['内容', '值', '信息', '结果', '数据', '资料', '对应值']
const COUNTERPARTY_HINTS = ['对方', '对手', '交易对手', '收款', '付款']

export const getWorkbookSheetGroupKey = (sheet: Pick<WorkbookInspectSheet, 'filePath' | 'sheetName'>) =>
    `${sheet.filePath}__${sheet.sheetName || 'default'}`

const normalizeText = (value: unknown) => String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[：:|｜\/\\\-_.()[\]（）【】]/g, '')

const toDisplayText = (value: unknown): string => {
    if (value === undefined || value === null) return ''
    if (value instanceof Date) return value.toISOString()
    if (typeof value !== 'object') return String(value).trim()

    const record = value as Record<string, unknown>
    if (typeof record.text === 'string') return record.text.trim()
    if (Array.isArray(record.richText)) {
        return record.richText
            .map((part) => typeof part?.text === 'string' ? part.text : '')
            .join('')
            .trim()
    }
    if (record.result !== undefined) return toDisplayText(record.result)
    return String(value).trim()
}

const hasHint = (value: unknown, hints: string[]) => {
    const normalized = normalizeText(value)
    return hints.some(hint => normalized.includes(normalizeText(hint)))
}

const isCounterpartyLabel = (label: unknown) => {
    const normalized = normalizeText(label)
    return COUNTERPARTY_HINTS.some(hint => normalized.includes(normalizeText(hint)))
}

const aliasMatches = (label: unknown, aliases: string[]) => {
    if (isCounterpartyLabel(label)) return false

    const normalized = normalizeText(label)
    if (!normalized) return false

    return aliases.some((alias) => {
        const normalizedAlias = normalizeText(alias)
        return normalized === normalizedAlias
            || normalized.endsWith(normalizedAlias)
            || normalized.includes(normalizedAlias)
    })
}

const matchAccountField = (label: unknown): WorkbookCompletionFieldKey | null => {
    const normalized = normalizeText(label)
    const nonAccountLabels = [
        '账户余额',
        '账户状态',
        '账户类型',
        '账户性质',
        '开户机构号',
    ]
    if (nonAccountLabels.some(item => normalized === normalizeText(item))) return null

    for (const key of COMPLETION_FIELD_KEYS) {
        if (aliasMatches(label, FIELD_ALIASES[key])) return key
    }
    return null
}

const scoreAliases = (
    labels: unknown[],
    aliasMap: Record<string, string[]>,
) => Object.values(aliasMap).filter((aliases) =>
    labels.some(label => aliasMatches(label, aliases)),
).length

const parseExtraData = (value: unknown): DataImportRow | null => {
    if (!value) return null
    if (typeof value === 'object' && !Array.isArray(value)) return value as DataImportRow
    if (typeof value !== 'string') return null

    try {
        const parsed = JSON.parse(value)
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? parsed as DataImportRow
            : null
    } catch {
        return null
    }
}

const expandRow = (row: DataImportRow): DataImportRow => {
    const extra = parseExtraData(row.extra_data)
    return extra ? { ...extra, ...row } : row
}

const collectRows = (sheet: WorkbookInspectSheet) => {
    const rows: DataImportRow[] = []
    if (sheet.formData && typeof sheet.formData === 'object') {
        rows.push(expandRow(sheet.formData))
    }
    if (Array.isArray(sheet.contextRows)) {
        rows.push(...sheet.contextRows
            .filter(row => row && typeof row === 'object')
            .map(row => expandRow(row)))
    }
    if (Array.isArray(sheet.preview)) {
        rows.push(...sheet.preview
            .filter(row => row && typeof row === 'object')
            .map(row => expandRow(row)))
    }
    return rows
}

const collectContextRows = (sheet: WorkbookInspectSheet) => (
    Array.isArray(sheet.contextRows)
        ? sheet.contextRows
            .filter(row => row && typeof row === 'object')
            .map(row => expandRow(row))
        : []
)

const entryHasValue = ([, value]: [string, unknown]) => hasNonEmptyValue(toDisplayText(value))

const isValueHeader = (header: string) => aliasMatches(header, VALUE_HEADER_ALIASES)

const isLabelHeader = (header: string) => aliasMatches(header, LABEL_HEADER_ALIASES)

const chooseValueForLabel = (
    entries: Array<[string, unknown]>,
    labelEntryIndex: number,
) => {
    const labelKey = entries[labelEntryIndex][0]

    const explicitValue = entries.find(([key, value], index) =>
        index !== labelEntryIndex && key !== labelKey && isValueHeader(key) && hasNonEmptyValue(toDisplayText(value)),
    )
    if (explicitValue) return explicitValue[1]

    if (entries.length === 2) {
        return entries[labelEntryIndex === 0 ? 1 : 0][1]
    }

    const nextEntry = entries[labelEntryIndex + 1]
    if (nextEntry && hasNonEmptyValue(toDisplayText(nextEntry[1]))) return nextEntry[1]

    const fallback = entries.find(([, value], index) =>
        index !== labelEntryIndex && hasNonEmptyValue(toDisplayText(value)),
    )
    return fallback ? fallback[1] : undefined
}

const assignContextValue = (
    context: AccountContext,
    fieldKey: WorkbookCompletionFieldKey,
    value: unknown,
    label: string | undefined,
) => {
    if (context.values[fieldKey] !== undefined) return
    const displayValue = toDisplayText(value)
    if (!hasNonEmptyValue(displayValue)) return

    context.values[fieldKey] = displayValue
    context.sources[fieldKey] = {
        sheetName: context.sheet.sheetName || 'default',
        label,
    }
}

const extractDirectFields = (context: AccountContext, row: DataImportRow) => {
    for (const [header, value] of Object.entries(row)) {
        const fieldKey = matchAccountField(header)
        if (!fieldKey) continue
        assignContextValue(context, fieldKey, value, header)
    }
}

const extractKeyValueFields = (context: AccountContext, row: DataImportRow) => {
    const entries = Object.entries(row)
        .filter(entryHasValue)
        .map(([key, value]) => [key, toDisplayText(value)] as [string, string])

    entries.forEach(([key, value], index) => {
        const fieldKey = matchAccountField(value) || (isLabelHeader(key) ? matchAccountField(value) : null)
        if (!fieldKey) return

        const extractedValue = chooseValueForLabel(entries, index)
        assignContextValue(context, fieldKey, extractedValue, value || key)
    })
}

const extractAccountContext = (sheet: WorkbookInspectSheet): AccountContext => {
    const context: AccountContext = {
        sheet,
        values: {},
        sources: {},
    }

    for (const row of collectRows(sheet)) {
        extractDirectFields(context, row)
        extractKeyValueFields(context, row)
    }

    return context
}

const extractAccountContextFromRow = (
    sheet: WorkbookInspectSheet,
    row: DataImportRow,
): AccountContext => {
    const context: AccountContext = {
        sheet,
        values: {},
        sources: {},
    }

    extractDirectFields(context, row)
    extractKeyValueFields(context, row)
    return context
}

const getContextIdentity = (context: AccountContext) => [
    context.values.account,
    context.values.card_number,
    context.values.id_card,
    context.values.account_name,
].map(value => normalizeText(toDisplayText(value))).join('|')

const dedupeAccountContexts = (contexts: AccountContext[]) => {
    const seen = new Set<string>()
    const deduped: AccountContext[] = []

    for (const context of contexts) {
        const identity = getContextIdentity(context)
        if (!identity || seen.has(identity)) continue
        seen.add(identity)
        deduped.push(context)
    }

    return deduped
}

const extractCandidateAccountContexts = (
    sheet: WorkbookInspectSheet,
    aggregateContext: AccountContext,
) => {
    const rowContexts = collectRows(sheet)
        .map(row => extractAccountContextFromRow(sheet, row))
        .filter(context => countRequiredCompletionValues(context) >= 2)

    const dedupedRows = dedupeAccountContexts(rowContexts)
    if (dedupedRows.length > 0) return dedupedRows

    return countRequiredCompletionValues(aggregateContext) >= 2 ? [aggregateContext] : []
}

const extractEmbeddedAccountContexts = (sheet: WorkbookInspectSheet) => {
    const contextRows = collectContextRows(sheet)
    const rowContexts = contextRows
        .map(row => extractAccountContextFromRow(sheet, row))
        .filter(context => countRequiredCompletionValues(context) >= 1)

    const dedupedRows = dedupeAccountContexts(rowContexts)
    const hasConflictingValues = REQUIRED_BANK_COMPLETION_KEYS.some((key) => {
        const values = new Set(dedupedRows
            .map(context => normalizeText(toDisplayText(context.values[key])))
            .filter(Boolean))
        return values.size > 1
    })

    const aggregateContext = extractAccountContext({
        ...sheet,
        formData: null,
        preview: [],
        contextRows,
    })

    if (!hasConflictingValues && countRequiredCompletionValues(aggregateContext) >= 2) {
        return [aggregateContext]
    }

    const usableRows = dedupedRows.filter(context => countRequiredCompletionValues(context) >= 2)
    return countRequiredCompletionValues(aggregateContext) >= 2
        ? usableRows
        : dedupedRows
}

const countRequiredCompletionValues = (context: AccountContext) =>
    REQUIRED_BANK_COMPLETION_KEYS.filter(key => hasNonEmptyValue(context.values[key])).length

const CONTEXT_MATCH_WEIGHTS: Record<WorkbookCompletionFieldKey, number> = {
    account_name: 2,
    account: 4,
    card_number: 4,
    id_card: 3,
    bank_name: 1,
    open_org_name: 1,
}

const STRONG_CONTEXT_MATCH_KEYS: WorkbookCompletionFieldKey[] = [
    'account_name',
    'account',
    'card_number',
    'id_card',
]

const isUsefulContextMatchValue = (fieldKey: WorkbookCompletionFieldKey, value: unknown) => {
    const text = normalizeText(toDisplayText(value))
    if (!text) return false
    if (fieldKey === 'account' || fieldKey === 'card_number' || fieldKey === 'id_card') {
        return text.length >= 4
    }
    return text.length >= 2
}

const buildSheetSearchText = (sheet: WorkbookInspectSheet) => {
    const parts: string[] = [
        toDisplayText(sheet.sheetName),
        toDisplayText(sheet.fileName),
        ...(Array.isArray(sheet.headers) ? sheet.headers.map(toDisplayText) : []),
    ]

    collectRows(sheet).slice(0, 8).forEach((row) => {
        Object.entries(row).forEach(([key, value]) => {
            parts.push(key, toDisplayText(value))
        })
    })

    return normalizeText(parts.join('|'))
}

const scoreAccountContextMatch = (context: AccountContext, transactionSheet: WorkbookInspectSheet) => {
    const searchText = buildSheetSearchText(transactionSheet)
    let score = 0
    let hasStrongMatch = false

    for (const key of COMPLETION_FIELD_KEYS) {
        const value = context.values[key]
        if (!isUsefulContextMatchValue(key, value)) continue

        const normalizedValue = normalizeText(toDisplayText(value))
        if (!searchText.includes(normalizedValue)) continue

        score += CONTEXT_MATCH_WEIGHTS[key]
        if (STRONG_CONTEXT_MATCH_KEYS.includes(key)) {
            hasStrongMatch = true
        }
    }

    return hasStrongMatch ? score : 0
}

const resolveAccountContextForTransaction = (
    accountContexts: AccountContext[],
    transactionSheet: WorkbookInspectSheet,
) => {
    if (accountContexts.length === 1) return accountContexts[0]

    const scored = accountContexts
        .map(context => ({ context, score: scoreAccountContextMatch(context, transactionSheet) }))
        .filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score)

    if (scored.length === 0) return null
    if (scored.length > 1 && scored[0].score === scored[1].score) return null

    return scored[0].context
}

const classifySheet = (sheet: WorkbookInspectSheet, context: AccountContext): WorkbookSheetRole => {
    if (sheet.error) return 'unknown'

    const headers = Array.isArray(sheet.headers) ? sheet.headers : []
    const transactionScore = scoreAliases(headers, TRANSACTION_ALIASES)
    const accountScore = scoreAliases(headers, FIELD_ALIASES) + Object.keys(context.values).length
    const sheetName = sheet.sheetName || ''

    if (transactionScore >= 2 || (transactionScore >= 1 && hasHint(sheetName, TRANSACTION_SHEET_NAME_HINTS))) {
        return 'transaction'
    }

    if (
        hasHint(sheetName, ACCOUNT_SHEET_NAME_HINTS)
        || countRequiredCompletionValues(context) >= 2
        || accountScore >= 3
    ) {
        return 'account_info'
    }

    return 'unknown'
}

const groupSheetsByFile = (sheets: WorkbookInspectSheet[]) => {
    const byFile = new Map<string, WorkbookInspectSheet[]>()
    for (const sheet of sheets) {
        if (!sheet.filePath) continue
        const list = byFile.get(sheet.filePath) || []
        list.push(sheet)
        byFile.set(sheet.filePath, list)
    }
    return byFile
}

const createEmptyAssignment = (sheetRole: WorkbookSheetRole): WorkbookCompletionAssignment => ({
    sheetRole,
    completionValues: {},
    completionSources: {},
})

const buildCompletionValues = (context: AccountContext) => {
    const completionValues: DataImportCustomValues = {}
    const completionSources: Record<string, WorkbookCompletionSource> = {}

    for (const key of COMPLETION_FIELD_KEYS) {
        if (!hasNonEmptyValue(context.values[key])) continue
        completionValues[key] = context.values[key]
        const source = context.sources[key]
        if (source) completionSources[key] = source
    }

    return { completionValues, completionSources }
}

const areContextValuesEqual = (left: unknown, right: unknown) => (
    normalizeText(toDisplayText(left)) === normalizeText(toDisplayText(right))
)

const buildSharedCompletionValues = (contexts: AccountContext[]) => {
    if (contexts.length === 0) return { completionValues: {}, completionSources: {} }
    if (contexts.length === 1) return buildCompletionValues(contexts[0])

    const completionValues: DataImportCustomValues = {}
    const completionSources: Record<string, WorkbookCompletionSource> = {}

    for (const key of COMPLETION_FIELD_KEYS) {
        const firstValue = contexts[0].values[key]
        if (!hasNonEmptyValue(firstValue)) continue
        if (!contexts.every(context => hasNonEmptyValue(context.values[key]) && areContextValuesEqual(context.values[key], firstValue))) {
            continue
        }

        completionValues[key] = firstValue
        const source = contexts[0].sources[key]
        if (source) completionSources[key] = source
    }

    return { completionValues, completionSources }
}

export const buildWorkbookCompletionAssignments = (
    sheets: WorkbookInspectSheet[],
): Record<string, WorkbookCompletionAssignment> => {
    const assignments: Record<string, WorkbookCompletionAssignment> = {}
    const byFile = groupSheetsByFile(sheets)

    for (const workbookSheets of byFile.values()) {
        const contexts = workbookSheets.map((sheet) => {
            const context = extractAccountContext(sheet)
            const sheetRole = classifySheet(sheet, context)
            assignments[getWorkbookSheetGroupKey(sheet)] = createEmptyAssignment(sheetRole)
            return {
                context,
                accountContexts: sheetRole === 'account_info'
                    ? extractCandidateAccountContexts(sheet, context)
                    : [],
                embeddedAccountContexts: sheetRole === 'transaction'
                    ? extractEmbeddedAccountContexts(sheet)
                    : [],
                sheetRole,
            }
        })

        const accountContexts = contexts
            .filter(item => item.sheetRole === 'account_info')
            .flatMap(item => item.accountContexts)
        const embeddedAccountContexts = contexts
            .filter(item => item.sheetRole === 'transaction')
            .flatMap(item => item.embeddedAccountContexts)
        for (const { context, embeddedAccountContexts: currentEmbeddedContexts, sheetRole } of contexts) {
            if (sheetRole !== 'transaction') continue

            const accountContext = resolveAccountContextForTransaction(accountContexts, context.sheet)

            const groupKey = getWorkbookSheetGroupKey(context.sheet)
            const completed = accountContext
                ? buildCompletionValues(accountContext)
                : buildSharedCompletionValues(currentEmbeddedContexts)

            assignments[groupKey] = {
                sheetRole: 'transaction',
                completionValues: completed.completionValues,
                completionSources: completed.completionSources,
            }
        }
    }

    return assignments
}

export const getCompletionPreviewColumns = (
    group: {
        completionValues?: DataImportCustomValues;
        completionSources?: Record<string, WorkbookCompletionSource>;
    },
    fieldDefinitions: Array<{ key: string; label: string }> = [],
): CompletionPreviewColumn[] => {
    const fieldLabelMap = new Map(fieldDefinitions.map(field => [field.key, field.label]))

    return Object.entries(group.completionValues || {})
        .filter(([, value]) => hasNonEmptyValue(value))
        .map(([key, value]) => ({
            key,
            label: fieldLabelMap.get(key) || FIELD_LABELS[key as WorkbookCompletionFieldKey] || key,
            value,
            source: group.completionSources?.[key],
        }))
}

export const getCompletionSummaryItems = (
    group: {
        completionValues?: DataImportCustomValues;
        completionSources?: Record<string, WorkbookCompletionSource>;
    },
    fieldDefinitions: Array<{ key: string; label: string }> = [],
) => getCompletionPreviewColumns(group, fieldDefinitions)
    .map(({ key, label, source }) => ({ key, label, source }))
