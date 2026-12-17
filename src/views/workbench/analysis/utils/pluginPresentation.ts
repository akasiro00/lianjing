import { normalizePluginParamFields } from './pluginParams'

export function getPluginIcon(id: string) {
  if (id.includes('bank') || id.includes('money')) return '¥'
  if (id.includes('call') || id.includes('phone')) return '☎'
  if (id.includes('travel') || id.includes('trip')) return '✈'
  if (id.includes('relation') || id.includes('graph')) return '◎'
  if (id.includes('risk')) return '!'
  return '⚙'
}

export function getPluginParamSchema(plugin: any) {
  return normalizePluginParamFields(plugin?.schema?.fields || plugin?.schema || plugin?.params)
}
