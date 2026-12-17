const padDatePart = (value: number) => String(value).padStart(2, '0')

export function formatTemplateTimestamp(date = new Date()): string {
  return [
    date.getFullYear(),
    padDatePart(date.getMonth() + 1),
    padDatePart(date.getDate()),
    padDatePart(date.getHours()),
    padDatePart(date.getMinutes()),
    padDatePart(date.getSeconds()),
  ].join('')
}

export function buildDefaultTemplateName(dataTypeName: string, date = new Date()): string {
  const prefix = dataTypeName.trim() || '数据模板'
  return `${prefix}${formatTemplateTimestamp(date)}`
}
