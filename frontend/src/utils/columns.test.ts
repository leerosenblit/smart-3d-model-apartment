import { describe, expect, it } from 'vitest'
import type { RoomStyle, Wall } from '../types'
import { isSlidingDoor } from './geometry'
import { detectRooms, roomAt, styleIndexForRoom } from './rooms'

let n = 0
const wall = (x1: number, y1: number, x2: number, y2: number, t = 15, extra: Partial<Wall> = {}): Wall => ({ id: `c${++n}`, x1, y1, x2, y2, thicknessCm: t, ...extra })
const shell = (): Wall[] => [wall(0, 0, 800, 0), wall(800, 0, 800, 400), wall(800, 400, 0, 400), wall(0, 400, 0, 0)]
const column = (x: number, y: number, s = 40) => wall(x - s / 2, y, x + s / 2, y, s, { column: true })

describe('columns', () => {
  it('a free-standing column does not split the room', () => {
    expect(detectRooms([...shell(), column(400, 200)])!.rooms).toHaveLength(1)
  })
  it('a column 60 cm from a wall is not sealed to it like a door jamb', () => {
    expect(detectRooms([...shell(), column(400, 100)])!.rooms).toHaveLength(1) // 60 cm above, 280 below
    expect(detectRooms([...shell(), column(100, 200)])!.rooms).toHaveLength(1) // 60 cm to the left wall
  })
})

describe('room styles', () => {
  it('when several styles fall in one room, the one nearest its centre wins', () => {
    const layout = detectRooms(shell())!
    const styles: RoomStyle[] = [
      { x: 400, y: 200, material: 'oak', name: 'סלון', kind: 'living' },
      { x: 40, y: 370, material: 'tile_beige', name: 'מסדרון', kind: 'hallway' }, // saved later, in a corner
    ]
    const id = roomAt(layout, 400, 200)
    expect(styles[styleIndexForRoom(layout, styles, id)].name).toBe('סלון')
  })
})

describe('sliding doors', () => {
  it('wide doors slide, normal doors and windows do not', () => {
    expect(isSlidingDoor({ kind: 'door', widthCm: 277 })).toBe(true)
    expect(isSlidingDoor({ kind: 'door', widthCm: 90 })).toBe(false)
    expect(isSlidingDoor({ kind: 'window', widthCm: 277 })).toBe(false)
  })
})
