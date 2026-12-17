export const createMutualCell = () => ({
  count: 0,
  inAmount: 0,
  outAmount: 0,
  rowIds: [] as string[],
})

export const getMutualPairKey = (left: any, right: any): string => {
  return [String(left?.id || ''), String(right?.id || '')]
    .sort((a, b) => a.localeCompare(b))
    .join('|')
}

