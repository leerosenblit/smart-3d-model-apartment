import { describe, expect, it } from 'vitest'
import type { PlacedItem, Wall } from '../types'
import { buildWalkColliders, computeClearances, snapItemToWalls, solidWalls } from './geometry'
import { detectRooms, roomAt } from './rooms'

let n = 0
const wall = (x1: number, y1: number, x2: number, y2: number, t = 15, virtual = false): Wall => ({
  id: `w${++n}`,
  x1,
  y1,
  x2,
  y2,
  thicknessCm: t,
  ...(virtual ? { virtual: true } : {}),
})
// 800 x 400 open-plan space; a virtual divider at x = 500 separates "living" from "kitchen"
const shell = (): Wall[] => [wall(0, 0, 800, 0), wall(800, 0, 800, 400), wall(800, 400, 0, 400), wall(0, 400, 0, 0)]

const item = (x: number, z: number): PlacedItem => ({
  id: 'it',
  productId: 1,
  xCm: x,
  zCm: z,
  rotationDeg: 0,
  title: 'sofa',
  storeName: 'T',
  productUrl: '',
  priceIls: 0,
  category: 'sofa',
  widthCm: 100,
  depthCm: 80,
  heightCm: 80,
  imageUrl: '',
})

describe('virtual room dividers', () => {
  it('split one open space into two rooms', () => {
    const open = detectRooms(shell())!
    expect(open.rooms).toHaveLength(1)

    const split = detectRooms([...shell(), wall(500, 0, 500, 400, 6, true)])!
    expect(split.rooms).toHaveLength(2)
    const left = roomAt(split, 250, 200)
    const right = roomAt(split, 650, 200)
    expect(left).toBeGreaterThanOrEqual(0)
    expect(right).toBeGreaterThanOrEqual(0)
    expect(left).not.toBe(right)
    const areas = split.rooms.map((r) => r.areaCm2 / 1e4).sort((a, b) => a - b)
    expect(areas[0]).toBeGreaterThan(10) // ~3 x 4 m kitchen
    expect(areas[1]).toBeGreaterThan(17) // ~5 x 4 m living room
  })

  it('a hairline divider still separates rooms', () => {
    const split = detectRooms([...shell(), wall(500, 0, 500, 400, 1, true)])!
    expect(split.rooms).toHaveLength(2)
  })

  it('a divider that stops short of a wall is sealed like a door gap', () => {
    // ends 90 cm before the far wall (an open passage): still two rooms
    const split = detectRooms([...shell(), wall(500, 0, 500, 310, 6, true)])!
    expect(split.rooms).toHaveLength(2)
  })

  it('do not block walking, clearances or wall snapping', () => {
    const divider = wall(500, 0, 500, 400, 6, true)
    const walls = [...shell(), divider]
    expect(solidWalls(walls)).not.toContain(divider)

    const withDivider = buildWalkColliders({ walls, openings: [], placedItems: [] })
    const without = buildWalkColliders({ walls: shell(), openings: [], placedItems: [] })
    expect(withDivider).toHaveLength(without.length)

    // sofa 20 cm left of the divider: its right-side clearance reaches the far wall, not the divider
    const sofa = item(430, 200)
    const right = computeClearances(sofa, { walls, placedItems: [] }).find((c) => c.side === 'right')!
    expect(right.target).toBe('wall')
    expect(right.cm).toBeGreaterThan(300)

    // and dragging it near the divider does not snap onto it
    const p = snapItemToWalls(sofa, walls, 30)
    expect(p.x).toBeCloseTo(430)
  })
})
