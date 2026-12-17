import { ElMessage } from 'element-plus'
import { TemplateManager } from '@/utils/templateManager'
import type { ImportState, Group } from './useImportState'
import {
    resolveColumnSplitsForHeaders,
    type DataImportColumnSplit,
} from '../../../electron/common/importColumnSplit'
import type { DataImportDebitCreditMappings } from '../../../electron/common/importDebitCreditMapping'
import { resolveGroupCustomValues } from './importCustomValues'

const debitCreditSourceSignature = (
    group: Pick<Group, 'mapping' | 'columnSplits'>,
): string => JSON.stringify({
    mappedHeaders: [group.mapping.debit_credit_flag]
        .flat()
        .filter((value): value is string => typeof value === 'string')
        .sort(),
    splitRules: (group.columnSplits || [])
        .filter(rule => (
            rule.firstTargetField === 'debit_credit_flag'
            || rule.secondTargetField === 'debit_credit_flag'
        ))
        .map(rule => JSON.stringify(rule))
        .sort(),
})

export function useImportTemplate(state: ImportState) {
    const { groups } = state;

    const updateMapping = (groupKey: string, header: string, fieldKey: string) => {
        const group = groups.value[groupKey]
        if (!group) return
        const previousDirectionSources = debitCreditSourceSignature(group)

        // 清除旧映射
        for (const key of Object.keys(group.mapping)) {
            const value = group.mapping[key]
            if (value === header) {
                delete group.mapping[key]
            } else if (Array.isArray(value) && value.includes(header)) {
                group.mapping[key] = value.filter((h: string) => h !== header)
                if (group.mapping[key].length === 0) delete group.mapping[key]
                else if (group.mapping[key].length === 1) group.mapping[key] = group.mapping[key][0]
            }
        }

        // 设置新映射
        if (fieldKey && fieldKey !== '_ignore_') {
            if (fieldKey === '_custom_') {
                group.mapping[`_custom_${header}`] = header
            } else {
                const existingMapping = group.mapping[fieldKey]
                if (existingMapping) {
                    if (Array.isArray(existingMapping)) {
                        if (!existingMapping.includes(header)) existingMapping.push(header)
                    } else {
                        group.mapping[fieldKey] = [existingMapping, header]
                    }
                } else {
                    group.mapping[fieldKey] = header
                }
            }
        }

        if (previousDirectionSources !== debitCreditSourceSignature(group)) {
            group.debitCreditMappings = {}
        }
    }

    const updateDebitCreditMappings = (
        groupKey: string,
        mappings: DataImportDebitCreditMappings,
    ) => {
        const group = groups.value[groupKey]
        if (!group) return
        group.debitCreditMappings = { ...mappings }
    }

    const updateColumnSplit = (
        groupKey: string,
        sourceHeader: string,
        split: DataImportColumnSplit | null,
    ) => {
        const group = groups.value[groupKey]
        if (!group) return
        const previousDirectionSources = debitCreditSourceSignature(group)

        const previous = (group.columnSplits || []).find(rule => rule.sourceHeader === sourceHeader)
        if (previous) {
            delete group.mapping[previous.firstTargetField]
            delete group.mapping[previous.secondTargetField]
        }
        for (const key of Object.keys(group.mapping)) {
            const mapped = group.mapping[key]
            if (mapped === sourceHeader) delete group.mapping[key]
            else if (Array.isArray(mapped) && mapped.includes(sourceHeader)) {
                const remaining = mapped.filter(header => header !== sourceHeader)
                if (remaining.length === 0) delete group.mapping[key]
                else group.mapping[key] = remaining.length === 1 ? remaining[0] : remaining
            }
        }

        group.columnSplits = (group.columnSplits || []).filter(rule => rule.sourceHeader !== sourceHeader)
        if (split) {
            delete group.mapping[split.firstTargetField]
            delete group.mapping[split.secondTargetField]
            group.columnSplits.push({ ...split, sourceHeader })
        }
        if (previousDirectionSources !== debitCreditSourceSignature(group)) {
            group.debitCreditMappings = {}
        }
    }

    const applyTemplate = async (groupKey: string, templateId: string) => {
        const group: Group = groups.value[groupKey];
        if (!group) return;

        if (!templateId) {
            group.mapping = {};
            group.columnSplits = [];
            group.debitCreditMappings = {};
            group.templateName = null;
            group.selectedTemplateId = undefined;
            group.matchScore = undefined;
            group.templateDefaults = {};
            return;
        }

        const template = await TemplateManager.getTemplate(templateId);
        if (!template) return;

        group.templateName = template.name;
        group.selectedTemplateId = template.id;
        group.templateDefaults = { ...(template.defaults || {}) };
        if (template.adapterId) group.adapterId = template.adapterId;
        group.mapping = {}; // 重置
        group.columnSplits = resolveColumnSplitsForHeaders(template.columnSplits, group.headers)
        group.debitCreditMappings = { ...(template.debitCreditMappings || {}) }

        let matchedSystemKeys = new Set<string>();
        const mappingsToIterate = template.mappings || {};
        const systemKeyToExpectedHeaders: Record<string, string[]> = {};

        if (template.isSystem) {
            for (const [header, key] of Object.entries(mappingsToIterate)) {
                const systemKey = key as string;
                if (!systemKeyToExpectedHeaders[systemKey]) systemKeyToExpectedHeaders[systemKey] = [];
                systemKeyToExpectedHeaders[systemKey].push(header);
            }
        } else {
            for (const [key, header] of Object.entries(mappingsToIterate)) {
                const systemKey = key;
                if (!systemKeyToExpectedHeaders[systemKey]) systemKeyToExpectedHeaders[systemKey] = [];
                if (Array.isArray(header)) systemKeyToExpectedHeaders[systemKey].push(...(header as string[]));
                else systemKeyToExpectedHeaders[systemKey].push(header as string);
            }
        }

        for (const [systemKey, expectedHeaders] of Object.entries(systemKeyToExpectedHeaders)) {
            let foundHeaders: string[] = [];
            for (const singleExpected of expectedHeaders) {
                let matchedHeader = group.headers.find(h => h === singleExpected);
                if (!matchedHeader) {
                    const normalizedExpected = String(singleExpected).trim().toLowerCase();
                    matchedHeader = group.headers.find(h => String(h).trim().toLowerCase() === normalizedExpected);
                }
                if (matchedHeader && !foundHeaders.includes(matchedHeader)) foundHeaders.push(matchedHeader);
            }

            if (foundHeaders.length > 0) {
                group.mapping[systemKey] = foundHeaders.length === 1 ? foundHeaders[0] : foundHeaders;
                matchedSystemKeys.add(systemKey);
            }
        }

        for (const split of group.columnSplits) {
            if (!group.headers.includes(split.sourceHeader)) continue
            matchedSystemKeys.add(split.firstTargetField)
            matchedSystemKeys.add(split.secondTargetField)
        }

        const totalFields = new Set([
            ...Object.keys(systemKeyToExpectedHeaders),
            ...group.columnSplits.flatMap(split => [split.firstTargetField, split.secondTargetField]),
        ]).size;
        group.matchScore = totalFields > 0 ? Math.round((matchedSystemKeys.size / totalFields) * 100) : 0;

        ElMessage.success(`已应用模版 "${template.name}"，匹配度 ${group.matchScore}%`);
    }

    const resolveCustomValues = (group: Group) => resolveGroupCustomValues(group)

    return {
        updateMapping,
        updateDebitCreditMappings,
        updateColumnSplit,
        applyTemplate,
        resolveCustomValues
    }
}
