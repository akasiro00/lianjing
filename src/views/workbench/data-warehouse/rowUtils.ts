import { formatDate } from '@/utils'
import { logger } from '@/utils/logger'

const dateFields = ['transaction_time', 'start_time', 'check_in_time', 'check_out_time']

export function normalizeWarehouseRow(row: any) {
  if (row.extra_data) {
    try {
      const extra = JSON.parse(row.extra_data)
      Object.assign(row, extra)
    } catch (error) {
      logger.error('解析 extra_data 失败', error)
    }
  }

  dateFields.forEach(field => {
    if (row[field]) row[field] = formatDate(row[field])
  })

  return row
}
