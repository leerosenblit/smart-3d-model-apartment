import type { PaintSettings, PlacedItem } from '../types'

/** Products drawn by a built-in parametric 3D model (so they can be repainted live) instead of a generated .glb. */
export const VINTAGE_CABINET_URL = 'owned://living-room/vintage-glass-cabinet'
export const NIGHTSTAND_URL = 'owned://bedroom/oak-white-nightstand'

export const isVintageCabinet = (i: Pick<PlacedItem, 'productUrl'>): boolean => i.productUrl === VINTAGE_CABINET_URL
export const isNightstand = (i: Pick<PlacedItem, 'productUrl'>): boolean => i.productUrl === NIGHTSTAND_URL
/** Preview-only fixtures and built-in parametric models never go through the Image-to-3D pipeline. */
export const isBuiltInModel = (i: Pick<PlacedItem, 'productUrl' | 'fixture'>): boolean =>
  !!i.fixture || isVintageCabinet(i) || isNightstand(i)

export const OAK_ORIGINAL = null

export const DEFAULT_PAINT: PaintSettings = { color: OAK_ORIGINAL, twoTone: false, hardware: 'brass' }
export const NIGHTSTAND_DEFAULT_PAINT: PaintSettings = { color: OAK_ORIGINAL, twoTone: false, frontColor: null, hardware: 'white' }

/** The Victoria bed's deep walnut, so a nightstand painted with it matches the bed. */
export const BED_WALNUT = '#664632'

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

/** Nightstand frame colours: the original light oak, the bed's walnut, and plain furniture colours. */
export const NIGHTSTAND_PRESETS: { name: string; color: string | null }[] = [
  { name: 'אלון טבעי מקורי', color: null },
  { name: 'אגוז שחור (כמו המיטה)', color: BED_WALNUT },
  { name: 'לבן', color: '#f1f1ef' },
  { name: 'שמנת / לבן שבור', color: '#efe8d8' },
  { name: 'בז׳ חם', color: '#cdb594' },
  { name: 'ירוק מרווה', color: '#9aab8c' },
  { name: 'כחול אבקתי', color: '#7e98ad' },
  { name: 'שחור מט', color: '#232325' },
]

/** Drawer-front colours: the original matte white first, then the frame colours (the bed walnut included). */
export const NIGHTSTAND_FRONT_PRESETS: { name: string; color: string | null }[] = [
  { name: 'לבן מקורי', color: null },
  ...NIGHTSTAND_PRESETS.filter((p) => p.color !== null && p.color !== '#f1f1ef'),
  { name: 'אלון טבעי', color: '#c9a273' },
]

export const HARDWARE_FINISHES = {
  brass: { name: 'פליז עתיק', color: '#a8843f', metalness: 0.85, roughness: 0.42 },
  black: { name: 'שחור מט', color: '#1d1d1f', metalness: 0.35, roughness: 0.6 },
  gold: { name: 'זהב מוברש', color: '#cfa84e', metalness: 0.92, roughness: 0.34 },
  white: { name: 'לבן', color: '#e4e5e6', metalness: 0.3, roughness: 0.45 },
} as const

type HardwareKey = PaintSettings['hardware']

/** What the paint panel offers for one repaintable piece. */
export interface PaintOptions {
  heading: string
  presets: { name: string; color: string | null }[]
  /** swatch of the unpainted original */
  originalSwatch: string
  defaults: PaintSettings
  /** extra on/off choices, each only meaningful once a paint colour is picked */
  toggles: { key: 'twoTone'; label: string }[]
  /** a separate colour for the drawer fronts (pieces with drawers in a different finish from the frame) */
  fronts?: { heading: string; presets: { name: string; color: string | null }[]; originalSwatch: string }
  hardware: HardwareKey[]
  resetLabel: string
}

const PAINT_OPTIONS: Record<string, PaintOptions> = {
  [VINTAGE_CABINET_URL]: {
    heading: 'צבע הארונית',
    presets: PAINT_PRESETS,
    originalSwatch: 'linear-gradient(135deg,#8a5a2b,#5b3416)',
    defaults: DEFAULT_PAINT,
    toggles: [{ key: 'twoTone', label: 'שני גוונים (משטח עליון בעץ טבעי)' }],
    hardware: ['brass', 'black', 'gold'],
    resetLabel: '↺ חזרה לאלון מקורי',
  },
  [NIGHTSTAND_URL]: {
    heading: 'צבע השידה (מסגרת)',
    presets: NIGHTSTAND_PRESETS,
    originalSwatch: 'linear-gradient(135deg,#dcb98a,#b88f5c)',
    defaults: NIGHTSTAND_DEFAULT_PAINT,
    toggles: [],
    fronts: { heading: 'צבע חזיתות המגירות', presets: NIGHTSTAND_FRONT_PRESETS, originalSwatch: '#f3f3f1' },
    hardware: ['white', 'black', 'gold', 'brass'],
    resetLabel: '↺ חזרה לאלון טבעי',
  },
}

/** Paint choices for an item, or undefined when it cannot be repainted. */
export const paintOptionsFor = (i: Pick<PlacedItem, 'productUrl'>): PaintOptions | undefined => PAINT_OPTIONS[i.productUrl]
