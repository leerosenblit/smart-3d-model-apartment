import { beforeEach, describe, expect, it } from 'vitest'
import type { FixtureKind, PlacedItem, Product } from '../types'
import { useAppStore } from './useAppStore'

const fx = (id: string, fixture: FixtureKind, xCm: number): PlacedItem => ({
  id, productId: 0, fixture, auto: true, xCm, zCm: 100, rotationDeg: 90,
  title: id, storeName: '', productUrl: '', priceIls: 0, category: 'other',
  widthCm: 60, depthCm: 60, heightCm: 90, imageUrl: '',
})
const st = () => useAppStore.getState()

describe('deleting a kitchen module', () => {
  beforeEach(() => {
    st().resetProject()
    useAppStore.setState({ placedItems: [fx('dw', 'kitchen_dishwasher', 700), fx('tower', 'kitchen_tower', 640)] })
  })

  it('keeps the worktop over the free space, in the same place', () => {
    st().removeItem('dw')
    const gap = st().placedItems.find((i) => i.fixture === 'kitchen_gap')!
    expect(st().placedItems.some((i) => i.id === 'dw')).toBe(false)
    expect(gap).toMatchObject({ xCm: 700, zCm: 100, rotationDeg: 90, widthCm: 60, depthCm: 60, heightCm: 90, auto: true })
  })

  it('a second delete removes the worktop too, and undo brings the dishwasher back', () => {
    st().removeItem('dw')
    const gap = st().placedItems.find((i) => i.fixture === 'kitchen_gap')!
    st().removeItem(gap.id)
    expect(st().placedItems.map((i) => i.id)).toEqual(['tower'])
    st().undo()
    st().undo()
    expect(st().placedItems.map((i) => i.id)).toEqual(['dw', 'tower'])
  })

  it('a tall module has no worktop to keep', () => {
    st().removeItem('tower')
    expect(st().placedItems.map((i) => i.id)).toEqual(['dw'])
  })
})

const product = (id: number, w: number, d: number, h: number, category: Product['category'] = 'appliance'): Product => ({
  id, store_name: 'באג', product_url: `u${id}`, title: `p${id}`, category, price_ils: 2511,
  width_cm: w, depth_cm: d, height_cm: h, image_url: '', model_3d_url: null, model_status: 'none', model_error: null, updated_at: '',
})

describe('putting a dishwasher in the free space', () => {
  beforeEach(() => {
    st().resetProject()
    useAppStore.setState({ placedItems: [fx('dw', 'kitchen_dishwasher', 700), fx('tower', 'kitchen_tower', 640)] })
    st().removeItem('dw')
  })

  it('drops straight into the space when dropped near it, turned like the run', () => {
    const id = st().addItemFromProduct(product(1, 60, 60, 84.5), 720, 130)
    expect(st().placedItems.find((i) => i.id === id)).toMatchObject({ xCm: 700, zCm: 100, rotationDeg: 90 })
  })

  it('keeps a shallower machine flush with the cabinet fronts', () => {
    // run turned 90°: the fronts face -x, so a 55 cm deep machine sits 2.5 cm towards the front
    const id = st().addItemFromProduct(product(2, 59.8, 55, 82), 700, 100)
    expect(st().placedItems.find((i) => i.id === id)).toMatchObject({ xCm: 697.5, zCm: 100, rotationDeg: 90 })
  })

  it('clicks in while dragged close, and comes out when dragged away', () => {
    const id = st().addItemFromProduct(product(3, 60, 60, 84.5), 1200, 600)
    st().moveItemLive(id, 690, 120)
    expect(st().placedItems.find((i) => i.id === id)).toMatchObject({ xCm: 700, zCm: 100, rotationDeg: 90 })
    st().moveItemLive(id, 900, 400)
    expect(st().placedItems.find((i) => i.id === id)).toMatchObject({ xCm: 900, zCm: 400 })
  })

  it('leaves alone what does not fit under the worktop or is not an appliance', () => {
    const fridge = st().addItemFromProduct(product(4, 60, 60, 185), 700, 100)
    const chair = st().addItemFromProduct(product(5, 45, 50, 80, 'chair'), 705, 105)
    expect(st().placedItems.find((i) => i.id === fridge)).toMatchObject({ rotationDeg: 0 })
    expect(st().placedItems.find((i) => i.id === chair)).toMatchObject({ xCm: 705, zCm: 105, rotationDeg: 0 })
  })
})
