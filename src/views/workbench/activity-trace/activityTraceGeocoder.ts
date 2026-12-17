const cityCoordinates: Record<string, [number, number]> = {
  北京: [39.9042, 116.4074],
  上海: [31.2304, 121.4737],
  杭州: [30.2741, 120.1551],
  广州: [23.1291, 113.2644],
  深圳: [22.5431, 114.0579],
  成都: [30.5728, 104.0668],
  武汉: [30.5928, 114.3055],
  西安: [34.3416, 108.9398],
  南京: [32.0603, 118.7969],
  重庆: [29.5630, 106.5516]
}

const getStableOffset = (value: string, salt: number) => {
  let hash = salt
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  }

  return ((hash % 1000) / 1000 - 0.5) * 0.05
}

export const resolveCityCoordinates = (name: string): [number, number] | null => {
  const normalizedName = String(name || '').trim()
  if (!normalizedName) return null

  for (const city of Object.keys(cityCoordinates)) {
    if (!normalizedName.includes(city)) continue

    const [lat, lng] = cityCoordinates[city]
    return [
      lat + getStableOffset(normalizedName, 17),
      lng + getStableOffset(normalizedName, 29)
    ]
  }

  return null
}
