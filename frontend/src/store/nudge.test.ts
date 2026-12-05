import { beforeEach, describe, expect, it } from 'vitest'
import type { PlacedItem } from '../types'
import { useAppStore } from './useAppStore'

const item = (id: string, xCm: number, zCm: number): PlacedItem => ({
  id, productId: 1, xCm, zCm, rotationDeg: 0,
  title: id, storeName: '', productUrl: '', priceIls: 0, category: 'other',
  widthCm: 50, depthCm: 50, heightCm: 50, imageUrl: '',
})
const st = () => useAppStore.getState()
const at = (id: string) => st().placedItems.find((i) => i.id === id)!

describe('arrow-key nudging', () => {
  beforeEach(() => {
    st().resetProject()
    useAppStore.setState({ placedItems: [item('a', 100, 100), item('b', 300, 100), item('c', 500, 100)] })
  })

  it('moves only the selected item, by the step given', () => {
    st().setSelected({ type: 'item', id: 'a' })
    st().nudgeSelected(1, 0)
    st().nudgeSelected(0, -10)
    expect(at('a')).toMatchObject({ xCm: 101, zCm: 90 })
    expect(at('b')).toMatchObject({ xCm: 300, zCm: 100 })
  })

  it('moves a whole Ctrl-selected group together', () => {
    st().selectItem('a', false)
    st().selectItem('b', true)
    st().nudgeSelected(0, 1)
    expect([at('a').zCm, at('b').zCm, at('c').zCm]).toEqual([101, 101, 100])
  })

  it('a burst of presses is one undo step', () => {
    st().setSelected({ type: 'item', id: 'a' })
    for (let k = 0; k < 5; k++) st().nudgeSelected(1, 0)
    expect(at('a').xCm).toBe(105)
    st().undo()
    expect(at('a').xCm).toBe(100)
  })

  it('does nothing without a selected item', () => {
    st().nudgeSelected(5, 5)
    expect(st().placedItems.map((i) => [i.xCm, i.zCm])).toEqual([[100, 100], [300, 100], [500, 100]])
    expect(st().past).toHaveLength(0)
  })
})
