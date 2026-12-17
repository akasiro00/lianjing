import { getMainKnex } from '../../database/knex'
import type { PivotConfig, PivotConfigList, SavePivotConfigRequest } from '../../types/pivot'

const PIVOT_CONFIG_TABLE = 'pivot_configs'

async function ensurePivotConfigTable(knex: any) {
  const tableExists = await knex.schema.hasTable(PIVOT_CONFIG_TABLE)
  if (tableExists) return

  await knex.schema.createTable(PIVOT_CONFIG_TABLE, (table: any) => {
    table.increments('id').primary()
    table.string('case_id').notNullable()
    table.string('name').notNullable()
    table.string('data_type').notNullable()
    table.json('config').notNullable()
    table.timestamp('created_at').defaultTo(knex.fn.now())
    table.timestamp('updated_at').defaultTo(knex.fn.now())
  })
}

function mapConfigRow(row: any): PivotConfigList {
  return {
    id: row.id,
    caseId: row.case_id,
    name: row.name,
    dataType: row.data_type,
    config: typeof row.config === 'string' ? JSON.parse(row.config) : row.config,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export async function savePivotConfig(request: SavePivotConfigRequest): Promise<PivotConfigList> {
  const { caseId, name, config } = request
  const knex = getMainKnex()
  await ensurePivotConfigTable(knex)

  const now = new Date().toISOString()
  const configData = {
    ...config,
    name,
    updatedAt: now
  }

  const existing = await knex(PIVOT_CONFIG_TABLE)
    .where('case_id', caseId)
    .where('name', name)
    .first()

  if (existing) {
    await knex(PIVOT_CONFIG_TABLE)
      .where('id', existing.id)
      .update({
        config: JSON.stringify(configData),
        updated_at: now
      })

    return {
      id: existing.id,
      caseId: existing.case_id,
      name: existing.name,
      dataType: existing.data_type,
      config: configData,
      createdAt: existing.created_at,
      updatedAt: now
    }
  }

  const configDataWithTime = {
    ...configData,
    createdAt: now
  }
  const [id] = await knex(PIVOT_CONFIG_TABLE).insert({
    case_id: caseId,
    name,
    data_type: config.dataType,
    config: JSON.stringify(configDataWithTime),
    created_at: now,
    updated_at: now
  })

  return {
    id,
    caseId,
    name,
    dataType: config.dataType,
    config: configDataWithTime,
    createdAt: now,
    updatedAt: now
  }
}

export async function listPivotConfigs(caseId: string): Promise<PivotConfigList[]> {
  const knex = getMainKnex()
  const tableExists = await knex.schema.hasTable(PIVOT_CONFIG_TABLE)
  if (!tableExists) return []

  const configs = await knex(PIVOT_CONFIG_TABLE)
    .where('case_id', caseId)
    .orderBy('created_at', 'desc')

  return configs.map(mapConfigRow)
}

export async function deletePivotConfig(caseId: string, configId: number | string): Promise<boolean> {
  const knex = getMainKnex()
  const tableExists = await knex.schema.hasTable(PIVOT_CONFIG_TABLE)
  if (!tableExists) return false

  const deleted = await knex(PIVOT_CONFIG_TABLE)
    .where('id', configId)
    .where('case_id', caseId)
    .del()

  return deleted > 0
}

export async function loadPivotConfig(caseId: string, configId: number | string): Promise<PivotConfig | null> {
  const knex = getMainKnex()
  const tableExists = await knex.schema.hasTable(PIVOT_CONFIG_TABLE)
  if (!tableExists) return null

  const config = await knex(PIVOT_CONFIG_TABLE)
    .where('id', configId)
    .where('case_id', caseId)
    .first()

  if (!config) return null
  return typeof config.config === 'string' ? JSON.parse(config.config) : config.config
}
