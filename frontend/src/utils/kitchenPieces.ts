// Kitchen pieces the user can add by hand from the 2D toolbar (🍳 מטבח). They are the same selectable modules the
// auto-furnisher builds fitted kitchens from: preview-only fixtures (no price, never in the budget).
import type { FixtureKind, PlacedItem } from '../types'
import { FIXTURES } from './autoFurnish'
import { uid } from './format'

export interface KitchenPiece {
  kind: FixtureKind
  /** underside height above the floor for wall-hung pieces */
  elevationCm: number
}

export const KITCHEN_PIECES: KitchenPiece[] = [
  { kind: 'counter', elevationCm: 0 },
  { kind: 'kitchen_base', elevationCm: 0 },
  { kind: 'kitchen_drawers', elevationCm: 0 },
  { kind: 'kitchen_sink', elevationCm: 0 },
  { kind: 'kitchen_dishwasher', elevationCm: 0 },
  { kind: 'kitchen_tower', elevationCm: 0 },
  { kind: 'kitchen_upper', elevationCm: 150 },
  { kind: 'kitchen_splash', elevationCm: 90 },
  { kind: 'wall_shelf', elevationCm: 150 },
]

/** A user-placed (not auto) fixture item at plan point (x, z). */
export function fixtureItem(kind: FixtureKind, xCm: number, zCm: number, elevationCm = 0): PlacedItem {
  const f = FIXTURES[kind]
  return {
    ...(elevationCm ? { elevationCm } : {}),
    id: uid('item'),
    productId: 0,
    fixture: kind,
    xCm: Math.round(xCm),
    zCm: Math.round(zCm),
    rotationDeg: 0,
    title: f.title,
    storeName: '',
    productUrl: '',
    priceIls: 0,
    category: 'other',
    widthCm: f.w,
    depthCm: f.d,
    heightCm: f.h,
    imageUrl: '',
  }
}
