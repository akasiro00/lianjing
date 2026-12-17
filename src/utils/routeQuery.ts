import type { LocationQueryValue } from 'vue-router'

type RouteQuerySingleValue = LocationQueryValue | LocationQueryValue[] | undefined

export function getSingleQueryValue(value: RouteQuerySingleValue): string | undefined {
  const normalized = Array.isArray(value) ? value[0] : value

  if (normalized === null || normalized === undefined || normalized === '') {
    return undefined
  }

  return String(normalized)
}
