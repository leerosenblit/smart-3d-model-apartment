import { describe, expect, it } from 'vitest'
import type { Opening, Wall } from '../types'
import { joinStraightWalls } from './geometry'
import { useAppStore } from '../store/useAppStore'

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, t = 20): Wall => ({ id, x1, y1, x2, y2, thicknessCm: t })
const door = (id: string, wallId: string, offsetCm: number): Opening => ({
  id, wallId, kind: 'door', offsetCm, widthCm: 80, heightCm: 210, sillCm: 0,
})

describe('joinStraightWalls', () => {
  it('joins a wall drawn on from the end of another into one wall that keeps the old id', () => {
    const j = joinStraightWalls([wall('old', 229, 572, 445, 572), wall('new', 445, 572, 545, 572)], [], ['new'])
    expect(j.walls).toEqual([wall('old', 229, 572, 545, 572)])
  })

  it('keeps openings where they are in the room, also when the new piece runs backwards before the start', () => {
    const j = joinStraightWalls(
      [wall('old', 200, 0, 400, 0), wall('new', 200, 0, 100, 0)],
      [door('d1', 'old', 50), door('d2', 'new', 30)],
      ['new'],
    )
    expect(j.walls).toEqual([wall('old', 100, 0, 400, 0)])
    expect(j.openings.map((o) => [o.id, o.wallId, o.offsetCm])).toEqual([['d1', 'old', 150], ['d2', 'old', 70]])
  })

  it('joins a gap filler with both neighbours', () => {
    const j = joinStraightWalls([wall('a', 0, 0, 100, 0), wall('b', 200, 0, 300, 0), wall('gap', 100, 0, 200, 0)], [], ['gap'])
    expect(j.walls).toEqual([wall('a', 0, 0, 300, 0)])
  })

  it('leaves corners, T junctions, different thicknesses and overlaps alone', () => {
    const cases: Wall[][] = [
      [wall('a', 0, 0, 100, 0), wall('b', 100, 0, 100, 100)], // corner
      [wall('a', 0, 0, 100, 0), wall('b', 50, 0, 50, 100)], // T
      [wall('a', 0, 0, 100, 0), wall('b', 100, 0, 200, 0, 10)], // thinner wall
      [wall('a', 0, 0, 100, 0), wall('b', 100, 0, 50, 0)], // folds back over it
      [wall('a', 0, 0, 100, 0), wall('b', 100, 5, 200, 5)], // parallel but offset
    ]
    for (const ws of cases) expect(joinStraightWalls(ws, []).changed).toBe(false)
  })
})

describe('drawing a wall', () => {
  it('always joins a straight continuation, as one undo step', () => {
    const st = useAppStore.getState
    st().resetProject()
    useAppStore.setState({ walls: [wall('old', 229, 572, 445, 572)] })
    const ids = st().addWalls([{ x1: 445, y1: 572, x2: 545, y2: 572, thicknessCm: 20 }])
    expect(ids).toEqual([])
    expect(st().walls).toEqual([wall('old', 229, 572, 545, 572)])
    st().undo()
    expect(st().walls).toEqual([wall('old', 229, 572, 445, 572)])
  })
})
