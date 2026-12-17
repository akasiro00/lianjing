import type { StandardEntityField } from './types'

export const STANDARD_ENTITY_FIELDS: StandardEntityField[] = [
  { key: 'name', label: '姓名/名称' },
  { key: 'id_card', label: '身份证/统信代码' },
  { key: 'phones', label: '联系电话' },
  { key: 'accounts', label: '银行账号' },
  { key: 'addresses', label: '地址' },
  { key: 'vehicles', label: '车辆信息' }
]

export const REQUIRED_ENTITY_FIELDS = [
  { label: '姓名 (name)', value: 'name' },
  { label: '身份证 (id_card)', value: 'id_card' },
  { label: '手机号 (phones)', value: 'phones' },
  { label: '银行卡 (accounts)', value: 'accounts' }
]

export const createDefaultEntityRule = () => ({
  entityType: 'person' as const,
  required: ['name'],
  name: [],
  id_card: [],
  phones: [],
  extra: {}
})
