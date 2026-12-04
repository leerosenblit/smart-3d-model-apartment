import { describe, expect, it } from 'vitest'
import type { RoomKind, Wall } from '../types'
import { planFurniture } from './autoFurnish'
import type { FurnishRoom } from './autoFurnish'
import { fixtureItem, KITCHEN_PIECES } from './kitchenPieces'
import { detectRooms } from './rooms'
import { roomStats } from './roomTyping'

let n = 0
const wall = (x1: number, y1: number, x2: number, y2: number, t = 15): Wall => ({ id: `k${++n}`, x1, y1, x2, y2, thicknessCm: t })
const box = (w: number, h: number): Wall[] => [wall(0, 0, w, 0), wall(w, 0, w, h), wall(w, h, 0, h), wall(0, h, 0, 0)]

function plan(kind: RoomKind, walls: Wall[]) {
  const layout = detectRooms(walls)!
  const stats = roomStats(layout, walls, [])
  const rooms: FurnishRoom[] = layout.rooms.map((r) => ({
    id: r.id,
    kind,
    areaM2: r.areaCm2 / 1e4,
    minX: stats[r.id].minX,
    minY: stats[r.id].minY,
    maxX: stats[r.id].maxX,
    maxY: stats[r.id].maxY,
  }))
  return planFurniture(layout, rooms, walls, [], {}, {}, { fittings: false })
}
const isKitchen = (k?: string) => !!k && (k.startsWith('kitchen_') || k === 'counter')

describe('open-plan kitchens', () => {
  it('a large living room with no kitchen room gets a fitted kitchen', () => {
    expect(plan('living', box(800, 450)).some((p) => isKitchen(p.fixture?.kind))).toBe(true)
  })
  it('a small living room does not', () => {
    expect(plan('living', box(400, 400)).some((p) => isKitchen(p.fixture?.kind))).toBe(false)
  })
})

describe('kitchen pieces menu', () => {
  it('every piece is a real fixture; wall-hung ones start above the worktop', () => {
    for (const p of KITCHEN_PIECES) {
      const it = fixtureItem(p.kind, 100.4, 200.6, p.elevationCm)
      expect(it.fixture).toBe(p.kind)
      expect(it.priceIls).toBe(0)
      expect(it.auto).toBeUndefined() // user-placed: kept when auto-furnish rebuilds
      expect([it.xCm, it.zCm]).toEqual([100, 201])
    }
    expect(KITCHEN_PIECES.find((p) => p.kind === 'kitchen_upper')!.elevationCm).toBeGreaterThanOrEqual(140)
  })
})
