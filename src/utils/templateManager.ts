/**
 * @file templateManager.ts
 * @description 模板管理器，负责管理系统和用户定义的导入模板，提供自动匹配功能
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { getDataConfig, initFields } from './fields'
import { buildDefaultTemplateName } from './templates/templateNaming'
import { detectTypeAndTemplate, findBestTemplateForDataType } from './templates/templateMatching'
import { generateSystemTemplates } from './templates/systemTemplates'
import {
    deleteUserTemplate,
    loadUserTemplates,
    saveUserTemplate
} from './templates/userTemplateRepository'
import type { SaveUserTemplateOptions, Template, TemplateDetectionResult, TemplateOperationResult } from './templates/types'

export type { Template, TemplateDetectionResult, TemplateOperationResult } from './templates/types'

export class TemplateManager {
    private static async ensureConfigLoaded() {
        if (Object.keys(getDataConfig()).length === 0) {
            await initFields()
        }
    }

    static async getAllTemplates(): Promise<Record<string, Template>> {
        await this.ensureConfigLoaded()
        return {
            ...generateSystemTemplates(),
            ...(await loadUserTemplates())
        }
    }

    static async getTemplate(id: string): Promise<Template | null> {
        const templates = await this.getAllTemplates()
        return templates[id] || null
    }

    static async saveUserTemplate(
        name: string,
        dataType: string,
        mappings: Record<string, string | string[]>,
        optionsOrId?: string | SaveUserTemplateOptions
    ): Promise<TemplateOperationResult> {
        const options = typeof optionsOrId === 'string' ? { id: optionsOrId } : (optionsOrId || {})
        return saveUserTemplate(name, dataType, mappings, options)
    }

    static async getDefaultUserTemplateName(dataType: string, date = new Date()): Promise<string> {
        await this.ensureConfigLoaded()
        const dataTypeName = getDataConfig()[dataType]?.label || dataType || '数据模板'
        return buildDefaultTemplateName(dataTypeName, date)
    }

    static async resolveUserTemplateName(name: string | null | undefined, dataType: string): Promise<string> {
        const trimmedName = String(name || '').trim()
        if (trimmedName) return trimmedName
        return this.getDefaultUserTemplateName(dataType)
    }

    static async findTemplateByName(
        dataType: string,
        name: string,
        excludeId?: string
    ): Promise<Template | null> {
        const trimmedName = name.trim()
        if (!trimmedName) return null

        const templates = await this.getAllTemplates()
        return Object.values(templates).find(template => (
            template.dataType === dataType
            && template.name === trimmedName
            && template.id !== excludeId
        )) || null
    }

    static async findUserTemplateByName(
        dataType: string,
        name: string,
        excludeId?: string
    ): Promise<Template | null> {
        const trimmedName = name.trim()
        if (!trimmedName) return null

        const templates = await loadUserTemplates()
        return Object.values(templates).find(template => (
            template.dataType === dataType
            && template.name === trimmedName
            && template.id !== excludeId
        )) || null
    }

    static async deleteUserTemplate(id: string) {
        return deleteUserTemplate(id)
    }

    static async tryAutoMapFromTemplate(dataType: string, headers: string[]): Promise<Template | null> {
        const templatesMap = await this.getAllTemplates()
        return findBestTemplateForDataType(Object.values(templatesMap), dataType, headers)
    }

    static async detectTypeAndTemplate(headers: string[]): Promise<TemplateDetectionResult | null> {
        const templatesMap = await this.getAllTemplates()
        return detectTypeAndTemplate(Object.values(templatesMap), headers)
    }
}

