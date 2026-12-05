import { describe, expect, it } from 'vitest'
import type { FixtureKind, RoomKind, Wall } from '../types'
import { FIXTURES, planFurniture } from './autoFurnish'
import type { FurnishRoom } from './autoFurnish'
import { BUILTIN_PIECES, fixtureItem } from './kitchenPieces'
import { detectRooms } from './rooms'
import { roomStats } from './roomTyping'

let n = 0
const wall = (x1: number, y1: number, x2: number, y2: number, t = 15): Wall => ({ id: `b${++n}`, x1, y1, x2, y2, thicknessCm: t })
const box = (w: number, h: number): Wall[] => [wall(0, 0, w, 0), wall(w, 0, w, h), wall(w, h, 0, h), wall(0, h, 0, 0)]

function plan(kind: RoomKind, walls: Wall[], keep: ReturnType<typeof fixtureItem>[] = []) {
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
  return planFurniture(layout, rooms, walls, [], {}, {}, { fittings: false, keep })
}
const count = (ps: ReturnType<typeof plan>, k: FixtureKind) => ps.filter((p) => p.fixture?.kind === k).length

describe('bathroom and balcony built-ins menu', () => {
  it('every piece is a known fixture, placed by the user', () => {
    for (const p of BUILTIN_PIECES) {
      expect(FIXTURES[p.kind]).toBeDefined()
      const it = fixtureItem(p.kind, 50, 60, p.elevationCm)
      expect(it.auto).toBe(false)
      expect(it.priceIls).toBe(0)
    }
  })
})

describe('hand-placed built-ins', () => {
  const bath = box(220, 250)
  it('an empty bathroom gets a generated toilet and vanity', () => {
    const ps = plan('bathroom', bath)
    expect(count(ps, 'toilet')).toBe(1)
    expect(count(ps, 'sink')).toBe(1)
  })
  it('the real toilet and wall-hung vanity are not doubled', () => {
    const toilet = { ...fixtureItem('toilet', 45, 60), rotationDeg: 270 }
    const vanity = { ...fixtureItem('vanity', 30, 140), rotationDeg: 270 }
    const ps = plan('bathroom', bath, [toilet, vanity])
    expect(count(ps, 'toilet')).toBe(0)
    expect(count(ps, 'sink')).toBe(0)
  })
  it('a built-in in one room leaves the next room alone', () => {
    const walls = [...box(440, 250), wall(220, 0, 220, 250, 10)]
    const toilet = { ...fixtureItem('toilet', 45, 60), rotationDeg: 270 }
    const ps = plan('bathroom', walls, [toilet])
    expect(count(ps, 'toilet')).toBe(1) // only the other bathroom gets one
  })
})
