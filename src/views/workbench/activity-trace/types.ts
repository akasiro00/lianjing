export type TracePoint = {
  lat: number
  lng: number
  info?: string
  type?: string
}

export type TraceTimelineEvent = {
  source_table?: string
  event_summary?: string
  event_time?: string
  identifier?: string
  location?: string
}

export type TraceProfile = {
  id?: number | string
  addresses?: string | string[]
  [key: string]: any
}
