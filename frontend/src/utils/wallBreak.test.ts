import { describe, expect, it } from 'vitest'
import type { Opening, Wall } from '../types'
import { buildWalkColliders, computeWallCutouts } from './geometry'

const op = (kind: Opening['kind'], offsetCm: number, widthCm: number, heightCm = 210, sillCm = 0): Opening => ({
  id: `${kind}${offsetCm}`, wallId: 'w', kind, offsetCm, widthCm, heightCm, sillCm,
})

describe('breaking a wall (passage)', () => {
  it('is a full-height gap, not a door notch', () => {
    const c = computeWallCutouts([op('passage', 200, 100)], 400, 270)
    expect(c.gaps).toEqual([{ x0: 150, x1: 250 }])
    expect(c.notches).toEqual([])
    expect(c.holes).toEqual([])
  })

  it('takes over doors and windows that overlap it', () => {
    const c = computeWallCutouts(
      [op('passage', 200, 100), op('door', 140, 60), op('window', 260, 60, 120, 90)],
      400,
      270,
    )
    expect(c.notches).toEqual([{ x0: 110, x1: 150, top: 210 }])
    expect(c.holes).toEqual([{ x0: 250, x1: 290, y0: 90, y1: 210 }])
  })

  it('can be walked through in walk mode', () => {
    const wall: Wall = { id: 'w', x1: 0, y1: 0, x2: 400, y2: 0, thicknessCm: 20 }
    const polys = buildWalkColliders({ walls: [wall], openings: [op('passage', 200, 100)], placedItems: [] })
    expect(polys).toHaveLength(2)
  })
})
