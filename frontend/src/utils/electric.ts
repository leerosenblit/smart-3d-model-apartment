// Electrical points on the walls (sockets, switches, TV / data outlets) and the furniture that would hide them.
import type { FixtureKind, PlacedItem } from '../types'
import { itemCorners, pointInPolygon } from './geometry'
import { isElectricPoint } from './kitchenPieces'

/** Surfaces a point can sit on or behind without being "hidden": tiles, paint bands, floors, cladding, mats. */
const SURFACES = new Set<FixtureKind>(['kitchen_splash', 'wall_band', 'stone_cladding', 'balcony_floor', 'bath_mat', 'balcony_curb', 'louvre_screen'])

/** How far (cm) in front of a point a piece of furniture still covers it: backs stand a little off the wall. */
const REACH_CM = 6

type Item = Pick<PlacedItem, 'id' | 'fixture' | 'title' | 'xCm' | 'zCm' | 'rotationDeg' | 'widthCm' | 'depthCm' | 'heightCm' | 'elevationCm'>

/**
 * For every electrical point that a piece of furniture (or a fitted unit) stands in front of, the title of the
 * first such piece. A point counts as hidden when its centre falls inside the piece's footprint (grown by a few cm,
 * since a back is rarely flush with the wall) and between the piece's underside and top.
 */
export function hiddenPoints(items: Item[]): Map<string, string> {
  const out = new Map<string, string>()
  const blockers = items.filter((i) => !isElectricPoint(i.fixture) && !(i.fixture && SURFACES.has(i.fixture)) && i.heightCm >= 3)
  if (!blockers.length) return out
  const shapes = blockers.map((b) => ({ b, poly: itemCorners({ ...b, widthCm: b.widthCm + REACH_CM, depthCm: b.depthCm + REACH_CM * 2 }) }))
  for (const p of items) {
    if (!isElectricPoint(p.fixture)) continue
    const y = (p.elevationCm ?? 0) + p.heightCm / 2
    const hit = shapes.find(({ b, poly }) => {
      const lo = b.elevationCm ?? 0
      return y >= lo && y <= lo + b.heightCm && pointInPolygon({ x: p.xCm, y: p.zCm }, poly)
    })
    if (hit) out.set(p.id, hit.b.title)
  }
  return out
}

/** Titles of the electrical points the given piece hides (for its selection panel). */
export function pointsHiddenBy(item: Item, items: Item[]): Item[] {
  const hidden = hiddenPoints(items.filter((i) => i.id === item.id || isElectricPoint(i.fixture)))
  return items.filter((i) => hidden.has(i.id))
}
