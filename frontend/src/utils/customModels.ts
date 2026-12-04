import type { PaintSettings, PlacedItem } from '../types'

/** Products drawn by a built-in parametric 3D model (so they can be repainted live) instead of a generated .glb. */
export const VINTAGE_CABINET_URL = 'owned://living-room/vintage-glass-cabinet'

export const isVintageCabinet = (i: Pick<PlacedItem, 'productUrl'>): boolean => i.productUrl === VINTAGE_CABINET_URL
/** Preview-only fixtures and built-in parametric models never go through the Image-to-3D pipeline. */
export const isBuiltInModel = (i: Pick<PlacedItem, 'productUrl' | 'fixture'>): boolean => !!i.fixture || isVintageCabinet(i)

export const OAK_ORIGINAL = null

export const DEFAULT_PAINT: PaintSettings = { color: OAK_ORIGINAL, twoTone: false, hardware: 'brass' }

/** Curated furniture paint colours. `color: null` is the original stained oak. */
export const PAINT_PRESETS: { name: string; color: string | null }[] = [
  { name: 'אלון מקורי', color: null },
  { name: 'שמנת / לבן שבור', color: '#efe8d8' },
  { name: 'ירוק מרווה', color: '#9aab8c' },
  { name: 'ירוק זית', color: '#6f7448' },
  { name: 'כחול אבקתי', color: '#7e98ad' },
  { name: 'כחול נייבי', color: '#243a5c' },
  { name: 'טרקוטה', color: '#bd6a4a' },
  { name: 'בז׳ חם', color: '#cdb594' },
  { name: 'שחור מט', color: '#232325' },
]

export const HARDWARE_FINISHES = {
  brass: { name: 'פליז עתיק', color: '#a8843f', metalness: 0.85, roughness: 0.42 },
  black: { name: 'שחור מט', color: '#1d1d1f', metalness: 0.35, roughness: 0.6 },
  gold: { name: 'זהב מוברש', color: '#cfa84e', metalness: 0.92, roughness: 0.34 },
} as const
