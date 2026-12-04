import { beforeEach, describe, expect, it } from 'vitest'
import type { PlacedItem } from '../types'
import { useAppStore } from './useAppStore'

const item = (id: string, xCm: number, zCm: number): PlacedItem => ({
  id,
  productId: 1,
  xCm,
  zCm,
  rotationDeg: 0,
  title: id,
  storeName: '',
  productUrl: '',
  priceIls: 100,
  category: 'chair',
  widthCm: 50,
  depthCm: 50,
  heightCm: 80,
  imageUrl: '',
})

const st = () => useAppStore.getState()

describe('Ctrl+click multi-select', () => {
  beforeEach(() => {
    st().resetProject()
    useAppStore.setState({ placedItems: [item('a', 0, 0), item('b', 100, 0), item('c', 0, 200)] })
  })

  it('adds and removes items with Ctrl and starts over with a plain click', () => {
    st().selectItem('a', false)
    st().selectItem('b', true)
    expect(st().selectedItemIds).toEqual(['a', 'b'])
    st().selectItem('c', true)
    st().selectItem('a', true)
    expect(st().selectedItemIds).toEqual(['b', 'c'])
    expect(st().selected).toEqual({ type: 'item', id: 'c' })
    st().selectItem('a', false)
    expect(st().selectedItemIds).toEqual([])
    expect(st().selected).toEqual({ type: 'item', id: 'a' })
  })

  it('a plain click inside the group keeps it, so the whole group can be dragged', () => {
    st().selectItem('a', false)
    st().selectItem('b', true)
    st().selectItem('a', false)
    expect(st().selectedItemIds).toEqual(['a', 'b'])
  })

  it('moves, rotates, duplicates and deletes the group together', () => {
    st().selectItem('a', false)
    st().selectItem('b', true)
    st().moveItemLive('a', 10, 20)
    const pos = () => st().placedItems.map((i) => [i.id, i.xCm, i.zCm])
    expect(pos()).toEqual([['a', 10, 20], ['b', 110, 20], ['c', 0, 200]])

    st().rotateItem90('a') // around the group centre (60, 20)
    const [a, b] = st().placedItems
    expect([a.xCm, a.zCm, a.rotationDeg]).toEqual([60, -30, 90])
    expect([b.xCm, b.zCm, b.rotationDeg]).toEqual([60, 70, 90])

    st().duplicateItem('a')
    expect(st().placedItems).toHaveLength(5)
    expect(st().selectedItemIds).toHaveLength(2)
    expect(st().selectedItemIds).not.toContain('a')

    st().deleteSelected()
    expect(st().placedItems.map((i) => i.id)).toEqual(['a', 'b', 'c'])
    expect(st().selectedItemIds).toEqual([])
  })
})
