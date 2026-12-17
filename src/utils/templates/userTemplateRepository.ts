import { logger } from '../logger'
import { isSystemTemplateId, parseUserTemplateDbId, userTplId } from './templateIds'
import type {
  ImportTemplateMappings,
  ImportTemplateRecord,
  SaveUserTemplateOptions,
  Template,
  TemplateOperationResult
} from './types'

export async function loadUserTemplates(): Promise<Record<string, Template>> {
  const userTemplates: Record<string, Template> = {}

  try {
    const res = await window.electronAPI.config.getImportTemplates()
    const dbTemplates = res && res.success ? res.data : []

    if (Array.isArray(dbTemplates)) {
      dbTemplates.forEach((template: ImportTemplateRecord) => {
        const id = userTplId(template.id)
        userTemplates[id] = {
          id,
          name: template.name,
          dataType: template.data_type,
          mappings: template.mappings,
          defaults: template.defaults || {},
          columnSplits: template.column_splits || [],
          debitCreditMappings: template.debit_credit_mappings || {},
          adapterId: template.adapter_id,
          adapterVersion: template.adapter_version,
          templateKey: template.template_key,
          source: template.source || 'user',
          isSystem: Boolean((template as any).is_system),
          createTime: template.created_at
        }
      })
    }
  } catch (error) {
    logger.error('获取后端模板失败', error)
  }

  return userTemplates
}

export async function saveUserTemplate(
  name: string,
  dataType: string,
  mappings: ImportTemplateMappings,
  options: SaveUserTemplateOptions = {}
): Promise<TemplateOperationResult> {
  try {
    let dbId: number | undefined
    if (options.id) {
      if (isSystemTemplateId(options.id)) {
        return { success: false, message: '系统内置模板无法直接编辑，请先复制为用户模板' }
      }

      const parsedDbId = parseUserTemplateDbId(options.id)
      if (parsedDbId === null) {
        return { success: false, message: '无效的模板 ID (非数据库 ID)' }
      }
      dbId = parsedDbId
    }

    const cleanMappings = JSON.parse(JSON.stringify(mappings))
    const res = await window.electronAPI.config.saveImportTemplate({
      ...(dbId ? { id: dbId } : {}),
      ...(options.overwrite ? { overwrite: true } : {}),
      name,
      dataType,
      mappings: cleanMappings,
      columnSplits: options.columnSplits || [],
      debitCreditMappings: options.debitCreditMappings || {},
    })

    if (!res.success) {
      throw new Error(res.message || '保存失败')
    }

    return { success: true, id: userTplId(res.data as number) }
  } catch (error: any) {
    logger.error('保存模板失败', error)
    return { success: false, message: error.message }
  }
}

export async function deleteUserTemplate(id: string): Promise<TemplateOperationResult> {
  try {
    if (isSystemTemplateId(id)) {
      return { success: false, message: '系统内置模板无法删除' }
    }

    const dbId = parseUserTemplateDbId(id)
    if (dbId === null) {
      return { success: false, message: '无效的模板 ID (非数据库 ID)' }
    }

    const res = await window.electronAPI.config.deleteImportTemplate(dbId)
    if (!res.success) {
      return { success: false, message: res.message || '删除失败' }
    }
    if (res.data === false) {
      return { success: false, message: '模板不存在或已被删除' }
    }

    return { success: true }
  } catch (error: any) {
    logger.error('删除模板失败', error)
    return { success: false, message: error.message }
  }
}
