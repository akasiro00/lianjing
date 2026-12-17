export const maskIdCard = (idCard: string) => {
  if (!idCard || idCard.length < 8) return idCard
  return `${idCard.substring(0, 6)}****${idCard.substring(idCard.length - 4)}`
}

export const getEntityAvatar = (entityType: string) => {
  return entityType === 'person' ? '👤' : '🏢'
}
