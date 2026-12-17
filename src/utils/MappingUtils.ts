/**
 * @file MappingUtils.ts
 * @description 映射工具类，用于自动检测模板和计算初始字段映射
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { TemplateManager } from './templateManager';
import { isHeaderToFieldTemplate } from './templates/templateIds';

export interface AutoMatchResult {
    detectedType?: string;
    detectedTemplate: any | null;
    matchScore: number;
    mapping: Record<string, any>;
}

export class MappingUtils {
    /**
     * 自动检测模板并计算 Sheet 的初始映射
     */
    static async autoMatchTemplate(headers: string[], recommendedTemplateId?: string): Promise<AutoMatchResult> {
        const normalizeHeader = (value: unknown) => String(value ?? '').trim().toLowerCase();
        const recommendedTemplate = recommendedTemplateId
            ? await TemplateManager.getTemplate(recommendedTemplateId)
            : null;
        let detection = recommendedTemplate
            ? { type: recommendedTemplate.dataType, template: recommendedTemplate }
            : await TemplateManager.detectTypeAndTemplate(headers);
        let detectedTypeWithoutTemplate: string | undefined;
        if (!recommendedTemplate && detection?.type === 'bank') {
            const isGenericSystemBankTemplate = detection.template.isSystem
                && detection.template.id === 'sys_bank_default'
                && !detection.template.adapterId;
            if (!isGenericSystemBankTemplate) {
                detectedTypeWithoutTemplate = 'bank';
                const genericBankTemplate = await TemplateManager.getTemplate('sys_bank_default');
                const normalizedHeaders = new Set(headers.map(normalizeHeader).filter(Boolean));
                const matchedSystemKeys = new Set<string>();
                const canUseGenericBankTemplate = genericBankTemplate?.isSystem
                    && genericBankTemplate.id === 'sys_bank_default'
                    && genericBankTemplate.dataType === 'bank'
                    && !genericBankTemplate.adapterId;

                if (canUseGenericBankTemplate) {
                    for (const [expectedHeader, systemKey] of Object.entries(genericBankTemplate.mappings || {})) {
                        if (normalizedHeaders.has(normalizeHeader(expectedHeader))) {
                            matchedSystemKeys.add(String(systemKey));
                        }
                    }
                }

                detection = canUseGenericBankTemplate && matchedSystemKeys.size >= 2
                    ? { type: 'bank', template: genericBankTemplate }
                    : null;
            }
        }

        let detectedType: string | undefined = detectedTypeWithoutTemplate;
        let detectedTemplate = null;
        let matchScore = 0;
        let mapping: Record<string, any> = {};

        if (detection) {
            detectedType = detection.type;
            detectedTemplate = detection.template;

            // 计算匹配分数和初始映射
            const matchedSystemKeys = new Set<string>();
            const mappingsToIterate = detectedTemplate.mappings || {};

            // 将所有预期的标题按其目标 systemKey 分组
            const systemKeyToExpectedHeaders: Record<string, string[]> = {};

            if (isHeaderToFieldTemplate(detectedTemplate)) {
                for (const [header, key] of Object.entries(mappingsToIterate)) {
                    const systemKey = key as string;
                    if (!systemKeyToExpectedHeaders[systemKey]) {
                        systemKeyToExpectedHeaders[systemKey] = [];
                    }
                    systemKeyToExpectedHeaders[systemKey].push(header);
                }
            } else {
                for (const [key, header] of Object.entries(mappingsToIterate)) {
                    const systemKey = key;
                    if (!systemKeyToExpectedHeaders[systemKey]) {
                        systemKeyToExpectedHeaders[systemKey] = [];
                    }
                    if (Array.isArray(header)) {
                        systemKeyToExpectedHeaders[systemKey].push(...header);
                    } else {
                        systemKeyToExpectedHeaders[systemKey].push(header as string);
                    }
                }
            }

            // 对于每个 systemKey，在 Excel 中查找所有匹配的标题
            for (const [systemKey, expectedHeaders] of Object.entries(systemKeyToExpectedHeaders)) {
                let foundHeaders: string[] = [];

                for (const singleExpected of expectedHeaders) {
                    // 首先精确匹配
                    let matchedHeader = headers.find(h => h === singleExpected);

                    // 如果没有精确匹配，则进行标准化匹配
                    if (!matchedHeader) {
                        const normalizedExpected = normalizeHeader(singleExpected);
                        matchedHeader = headers.find(h => normalizeHeader(h) === normalizedExpected);
                    }

                    if (matchedHeader && !foundHeaders.includes(matchedHeader)) {
                        foundHeaders.push(matchedHeader);
                    }
                }

                if (foundHeaders.length > 0) {
                    if (foundHeaders.length === 1) {
                        mapping[systemKey] = foundHeaders[0];
                    } else {
                        // 多个标题映射到同一个 systemKey
                        mapping[systemKey] = foundHeaders;
                    }
                    matchedSystemKeys.add(systemKey);
                }
            }

            const totalFields = Object.keys(systemKeyToExpectedHeaders).length;
            if (totalFields > 0) {
                matchScore = Math.round((matchedSystemKeys.size / totalFields) * 100);
            }
        }

        return {
            detectedType,
            detectedTemplate,
            matchScore,
            mapping
        };
    }
}
