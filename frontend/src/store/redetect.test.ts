import { beforeEach, describe, expect, it } from 'vitest'
import type { PlacedItem } from '../types'
import { useAppStore } from './useAppStore'

const item = (id: string, extra: Partial<PlacedItem> = {}): PlacedItem => ({
  id,
  productId: 1,
  xCm: 0,
  zCm: 0,
  rotationDeg: 0,
  title: id,
  storeName: '',
  productUrl: '',
  priceIls: 0,
  category: 'sofa',
  widthCm: 100,
  depthCm: 100,
  heightCm: 100,
  imageUrl: '',
  ...extra,
})

const walls = [{ x1: 0, y1: 0, x2: 400, y2: 0, thicknessCm: 20, openings: [] }]

describe('re-detecting the walls', () => {
  beforeEach(() => useAppStore.getState().resetProject())

  it('drops furniture the app placed itself (and any fixture) but keeps the user’s own items', () => {
    useAppStore.setState({
      placedItems: [item('mine'), item('auto-sofa', { auto: true }), item('tub', { fixture: 'bathtub', productId: 0 })],
    })
    useAppStore.getState().applyDetectedWalls(walls, true)
    expect(useAppStore.getState().placedItems.map((i) => i.id)).toEqual(['mine'])
  })

  it('keeps everything when walls are only added', () => {
    useAppStore.setState({ placedItems: [item('auto-sofa', { auto: true })] })
    useAppStore.getState().applyDetectedWalls(walls, false)
    expect(useAppStore.getState().placedItems).toHaveLength(1)
  })
})
