export interface ProfileSidebarItem {
  id: number
  name?: string
  id_card?: string
  credit_code?: string
  phones?: unknown[]
  accounts?: unknown[]
}

export type ProfileEntityType = 'person' | 'company' | string
