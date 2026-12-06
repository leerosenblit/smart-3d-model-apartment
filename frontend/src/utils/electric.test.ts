import { describe, expect, it } from 'vitest'
import type { PlacedItem } from '../types'
import { hiddenPoints, pointsHiddenBy } from './electric'
import { fixtureItem } from './kitchenPieces'

const furniture = (id: string, x: number, z: number, w: number, d: number, h: number, elevationCm = 0): PlacedItem => ({
  id, productId: 1, xCm: x, zCm: z, rotationDeg: 0, title: id, storeName: '', productUrl: '', priceIls: 100, category: 'sofa',
  widthCm: w, depthCm: d, heightCm: h, imageUrl: '', ...(elevationCm ? { elevationCm } : {}),
})
// a wall along y = 0, points on its face (y = 1)
const socket = { ...fixtureItem('socket', 100, 1, 30), id: 's1' }
const high = { ...fixtureItem('switch', 100, 1, 105), id: 's2' }

describe('electrical points hidden by furniture', () => {
  it('a sofa against the wall hides the low socket, not the switch above it', () => {
    const sofa = furniture('sofa', 100, 46, 220, 90, 85) // back 1 cm off the wall
    const h = hiddenPoints([socket, high, sofa])
    expect(h.get('s1')).toBe('sofa')
    expect(h.has('s2')).toBe(false)
    expect(pointsHiddenBy(sofa, [socket, high, sofa]).map((i) => i.id)).toEqual(['s1'])
  })
  it('a piece standing elsewhere, or a TV hung above, leaves it free', () => {
    expect(hiddenPoints([socket, furniture('chair', 300, 50, 50, 50, 90)]).size).toBe(0)
    expect(hiddenPoints([socket, furniture('tv', 100, 5, 120, 6, 70, 120)]).size).toBe(0)
  })
  it('tiles and paint bands are surfaces, not blockers', () => {
    const splash = { ...fixtureItem('kitchen_splash', 100, 2, 0), id: 'sp', widthCm: 200, heightCm: 60 }
    expect(hiddenPoints([socket, splash]).size).toBe(0)
  })
})
