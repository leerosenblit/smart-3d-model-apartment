import { describe, expect, it } from 'vitest'
import type { Wall } from '../types'
import { continuedWallThickness, endsAt, snapWallPoint } from './geometry'

// a vertical 20 cm wall whose centre line (x = 103.4) is off the 5 cm grid, like an auto-detected wall
const existing: Wall = { id: 'w1', x1: 103.4, y1: 0, x2: 103.4, y2: 300, thicknessCm: 20 }
const opts = { ortho: true, grid: 5, thr: 12 }

describe('snapWallPoint', () => {
  it('starts a wall on the centre line of the wall under the cursor, not on the grid next to it', () => {
    const s = snapWallPoint({ x: 108, y: 151 }, [existing], opts)
    expect(s.kind).toBe('wall')
    expect(s.point.x).toBeCloseTo(103.4)
    expect(s.point.y).toBeCloseTo(150) // rounded to the grid along a straight wall
  })

  it('snaps to a corner first', () => {
    const s = snapWallPoint({ x: 106, y: 296 }, [existing], opts)
    expect(s).toMatchObject({ kind: 'endpoint', point: { x: 103.4, y: 300 } })
  })

  it('ends a straight wall exactly on the centre line of the wall it runs into', () => {
    const s = snapWallPoint({ x: 97, y: 82 }, [existing], { ...opts, from: { x: 0, y: 80 } })
    expect(s.kind).toBe('wall')
    expect(s.point).toEqual({ x: 103.4, y: 80 })
  })

  it('lines a free point up with an existing corner and reports a guide', () => {
    const s = snapWallPoint({ x: 400, y: 297 }, [existing], opts)
    expect(s.kind).toBe('align')
    expect(s.point.y).toBe(300)
    expect(s.guides).toHaveLength(1)
  })

  it('takes the corner when the cursor is on the wall a little short of its end', () => {
    // 15 cm along the wall from the corner: outside the plain corner catch, but no grid step just short of it
    const s = snapWallPoint({ x: 106, y: 285 }, [existing], opts)
    expect(s).toMatchObject({ kind: 'endpoint', point: { x: 103.4, y: 300 } })
  })

  it('ignores the walls being dragged', () => {
    const s = snapWallPoint({ x: 104, y: 150 }, [existing], { ...opts, exclude: new Set(['w1']) })
    expect(s.kind).not.toBe('wall')
  })
})

describe('continuedWallThickness', () => {
  it('takes the thickness of the wall it extends in a straight line', () => {
    expect(continuedWallThickness({ x: 103.4, y: 300 }, { x: 103.4, y: 435 }, [existing], 10)).toBe(20)
  })
  it('keeps the chosen thickness for a wall beside or across it', () => {
    expect(continuedWallThickness({ x: 113.4, y: 0 }, { x: 113.4, y: 135 }, [existing], 10)).toBe(10)
    expect(continuedWallThickness({ x: 103.4, y: 100 }, { x: 300, y: 100 }, [existing], 10)).toBe(10)
  })
})

describe('endsAt', () => {
  it('finds every wall end on a corner', () => {
    const other: Wall = { id: 'w2', x1: 103.4, y1: 300, x2: 400, y2: 300, thicknessCm: 10 }
    expect(endsAt({ x: 103.4, y: 300 }, [existing, other])).toEqual([
      { id: 'w1', end: 2 },
      { id: 'w2', end: 1 },
    ])
  })
})
