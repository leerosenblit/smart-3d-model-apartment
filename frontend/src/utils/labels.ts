import type { Category } from '../types'

export const CATEGORY_LABELS: Record<Category, string> = {
  sofa: 'ספות',
  armchair: 'כורסאות',
  tv_unit: 'מזנוני טלוויזיה',
  coffee_table: 'שולחנות סלון',
  dining_table: 'שולחנות אוכל',
  chair: 'כיסאות',
  bed: 'מיטות',
  wardrobe: 'ארונות בגדים',
  storage: 'אחסון ושידות',
  desk: 'שולחנות עבודה',
  appliance: 'מוצרי חשמל',
  lighting: 'תאורה',
  decor: 'עיצוב',
  other: 'אחר',
}

export const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as Category[]

/** Colour filter of the catalog: key (backend `color` param) -> Hebrew label + swatch. */
export const COLOR_SWATCHES: { key: string; label: string; swatch: string }[] = [
  { key: 'white', label: 'לבן', swatch: '#f5f5f4' },
  { key: 'black', label: 'שחור', swatch: '#27272a' },
  { key: 'grey', label: 'אפור', swatch: '#8a8c92' },
  { key: 'beige', label: "בז' / שמנת", swatch: '#d8c8a8' },
  { key: 'brown', label: 'חום / אגוז', swatch: '#74503a' },
  { key: 'wood', label: 'עץ / אלון', swatch: '#c9a47a' },
  { key: 'blue', label: 'כחול', swatch: '#3a5c96' },
  { key: 'green', label: 'ירוק', swatch: '#4a7854' },
  { key: 'red', label: 'אדום / בורדו', swatch: '#8f2a3a' },
  { key: 'pink', label: 'ורוד', swatch: '#e0a2b2' },
  { key: 'yellow', label: 'צהוב / חרדל', swatch: '#d9a640' },
  { key: 'orange', label: 'כתום / טרקוטה', swatch: '#c96e45' },
  { key: 'gold', label: 'זהב / נחושת', swatch: '#c4a460' },
]

export const DND_MIME = 'application/x-roomcraft-product'

export const CATEGORY_COLORS: Record<Category, string> = {
  sofa: '#607d8b',
  armchair: '#a1887f',
  tv_unit: '#8d6e63',
  coffee_table: '#bcaaa4',
  dining_table: '#a1887f',
  chair: '#8d6e63',
  bed: '#7986cb',
  wardrobe: '#90a4ae',
  storage: '#a1887f',
  desk: '#4db6ac',
  appliance: '#78909c',
  lighting: '#fbc02d',
  decor: '#4db6ac',
  other: '#90a4ae',
}
