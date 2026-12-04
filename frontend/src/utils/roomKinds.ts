import type { FloorMaterialId, RoomKind } from '../types'

export interface RoomKindInfo {
  label: string
  material: FloorMaterialId
}

export const ROOM_KINDS: Record<RoomKind, RoomKindInfo> = {
  bedroom: { label: 'חדר שינה', material: 'oak' },
  master: { label: 'חדר שינה הורים', material: 'oak' },
  kids: { label: 'חדר ילדים', material: 'oak' },
  office: { label: 'חדר עבודה', material: 'oak' },
  guest: { label: 'חדר אורחים / עבודה', material: 'oak' },
  living: { label: 'סלון', material: 'oak' },
  dining: { label: 'פינת אוכל', material: 'oak' },
  kitchen: { label: 'מטבח', material: 'tile_beige' },
  bathroom: { label: 'חדר רחצה', material: 'tile_white' },
  toilet: { label: 'שירותים', material: 'tile_white' },
  laundry: { label: 'חדר כביסה', material: 'tile_white' },
  hallway: { label: 'מסדרון', material: 'walnut' },
  balcony: { label: 'מרפסת', material: 'tile_beige' },
  closet: { label: 'מלתחה', material: 'oak' },
  storage: { label: 'מחסן', material: 'concrete' },
  room: { label: 'חדר', material: 'oak' },
}

export const ROOM_KIND_ORDER = Object.keys(ROOM_KINDS) as RoomKind[]
export const isBedroomKind = (k?: RoomKind | null): boolean => k === 'bedroom' || k === 'master' || k === 'kids'

// room names people type (or the plan's labels) -> kind; first match wins, so the specific ones come first
const NAME_KINDS: [RegExp, RoomKind][] = [
  [/הורים|master/i, 'master'],
  [/ילדים|ילד|kids?/i, 'kids'],
  [/כביסה|laundry|שירות/i, 'laundry'],
  [/מלתחה|ארונות|closet|walk-?in/i, 'closet'],
  [/שירותים|שרות|wc|toilet/i, 'toilet'],
  [/רחצה|אמבט|מקלחת|bath|shower/i, 'bathroom'],
  [/מטבח|kitchen/i, 'kitchen'],
  [/סלון|living|salon/i, 'living'],
  [/מרפסת|גינה|balcon|terrace|patio/i, 'balcony'],
  [/מסדרון|פרוזדור|כניסה|hall/i, 'hallway'],
  [/עבודה|משרד|office|study/i, 'office'],
  [/מחסן|storage/i, 'storage'],
  [/שינה|bed/i, 'bedroom'],
  [/אוכל|dining/i, 'dining'],
]

/** The kind a room's name says it is ("מטבח" -> kitchen); undefined for generic names like "חדר 3". */
export function kindFromName(name: string | undefined): RoomKind | undefined {
  const n = name?.trim()
  if (!n) return undefined
  return NAME_KINDS.find(([re]) => re.test(n))?.[1]
}
