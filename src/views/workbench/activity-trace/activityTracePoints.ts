import { resolveCityCoordinates } from './activityTraceGeocoder'
import type { TracePoint, TraceProfile, TraceTimelineEvent } from './types'

const escapeHtml = (value: unknown) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const createPoint = (
  coordinates: [number, number],
  info: string,
  type: string
): TracePoint => ({
  lat: coordinates[0],
  lng: coordinates[1],
  info,
  type
})

const buildTransportDeparturePoint = (
  locationName: string,
  event: TraceTimelineEvent,
  label: string
): TracePoint | null => {
  const coordinates = resolveCityCoordinates(locationName)
  if (!coordinates) return null

  return createPoint(
    coordinates,
    `<b>${escapeHtml(locationName)} (${label})</b><br>时间: ${escapeHtml(event.event_time)}<br>编号: ${escapeHtml(event.identifier)}`,
    'transport'
  )
}

const parseTimelineLocation = (
  event: TraceTimelineEvent,
  points: TracePoint[]
): { locationName: string; type: string } => {
  const summary = String(event.event_summary || '')
  const sourceTable = String(event.source_table || '')

  if (sourceTable === 'accommodation_logs') {
    return {
      locationName: summary.match(/入住\s+(.+)/)?.[1] || '',
      type: 'visit'
    }
  }

  if (sourceTable === 'railway_records') {
    const match = summary.match(/从\s+(.+?)\s+到\s+(.+)/)
    if (!match) return { locationName: '', type: 'activity' }

    const departurePoint = buildTransportDeparturePoint(match[1], event, '出发')
    if (departurePoint) points.push(departurePoint)

    return { locationName: match[2], type: 'transport' }
  }

  if (sourceTable === 'flight_departure_records' || sourceTable === 'flight_booking_records') {
    const match = summary.match(/从\s+(.+?)\s+到\s+(.+)/)
    if (!match) return { locationName: '', type: 'activity' }

    const departurePoint = buildTransportDeparturePoint(match[1], event, '起飞')
    if (departurePoint) points.push(departurePoint)

    return { locationName: match[2], type: 'transport' }
  }

  return { locationName: '', type: 'activity' }
}

const addEventPoint = (event: TraceTimelineEvent, points: TracePoint[]) => {
  const { locationName, type } = parseTimelineLocation(event, points)
  const displayLocation = locationName || event.location || ''
  if (!displayLocation) return

  const coordinates = resolveCityCoordinates(displayLocation)
  if (!coordinates) return

  points.push(createPoint(
    coordinates,
    `<b>${escapeHtml(displayLocation)}</b><br>时间: ${escapeHtml(event.event_time)}<br>事件: ${escapeHtml(event.event_summary)}`,
    type
  ))
}

const parseProfileAddresses = (profile: TraceProfile): string[] => {
  const addresses = profile.addresses
  if (Array.isArray(addresses)) return addresses.map((item) => String(item)).filter(Boolean)
  if (!addresses) return []

  try {
    const parsed = JSON.parse(addresses)
    return Array.isArray(parsed) ? parsed.map((item) => String(item)).filter(Boolean) : []
  } catch {
    return [String(addresses)]
  }
}

const addProfileAddressPoints = (profile: TraceProfile, points: TracePoint[]) => {
  parseProfileAddresses(profile).forEach((address) => {
    const coordinates = resolveCityCoordinates(address)
    if (!coordinates) return

    points.push(createPoint(
      coordinates,
      `地址: ${escapeHtml(address)}`,
      'address'
    ))
  })
}

export const buildActivityTracePoints = (
  timeline: TraceTimelineEvent[],
  profile: TraceProfile
): TracePoint[] => {
  const points: TracePoint[] = []

  timeline.forEach((event) => addEventPoint(event, points))
  if (points.length === 0) addProfileAddressPoints(profile, points)

  return points
}
