import type { OwnedFurniture } from './autoFurnish'

/**
 * What one household already owns, plus the fixed fittings of its particular apartment. It comes from the local,
 * git-ignored `src/household.local.ts` (see `src/household.example.ts`). On a machine without that file everything
 * here is empty: auto-furnish then only suggests catalog products and no apartment-specific fittings are placed.
 */
export interface Household {
  /** catalog products (by store URL) that go into their room by default instead of a catalog suggestion */
  ownedUrls: Partial<Record<keyof OwnedFurniture, string>>
  /** bought but not placed by default */
  extraUrls: string[]
  /** how the "already at home" tab lists the owned products, by room */
  groups: { label: string; urls: string[] }[]
  /** also place the fixed fittings of one particular apartment (AC soffit, intercom, utility-shaft units, ...) */
  apartmentFittings: boolean
}

const local = import.meta.glob<{ default: Household }>('../household.local.ts', { eager: true })
const profile: Household | undefined = Object.values(local)[0]?.default

export const OWNED_URLS: Partial<Record<keyof OwnedFurniture, string>> = profile?.ownedUrls ?? {}
export const OWNED_EXTRA_URLS: string[] = profile?.extraUrls ?? []
export const ALL_OWNED_URLS = new Set<string>([...Object.values(OWNED_URLS), ...OWNED_EXTRA_URLS])
export const OWNED_GROUPS: { label: string; urls: string[] }[] = profile?.groups ?? []
export const APARTMENT_FITTINGS: boolean = profile?.apartmentFittings ?? false
