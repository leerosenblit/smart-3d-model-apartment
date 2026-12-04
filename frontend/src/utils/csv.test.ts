import { describe, expect, it } from 'vitest'
import type { PlacedItem } from '../types'
import { buildBom } from './csv'

const item = (id: string, productId: number, purchased?: boolean): PlacedItem => ({
  id,
  productId,
  purchased,
  xCm: 0,
  zCm: 0,
  rotationDeg: 0,
  title: `p${productId}`,
  storeName: 'S',
  productUrl: '',
  priceIls: 100,
  category: 'sofa',
  widthCm: 1,
  depthCm: 1,
  heightCm: 1,
  imageUrl: '',
})

describe('buildBom', () => {
  it('keeps bought and not-yet-bought copies of a product on separate lines', () => {
    const lines = buildBom([item('a', 1), item('b', 1), item('c', 1, true), item('d', 2, true)])
    expect(lines.filter((l) => !l.purchased).map((l) => [l.productId, l.qty])).toEqual([[1, 2]])
    expect(lines.filter((l) => l.purchased).map((l) => [l.productId, l.qty])).toEqual([[1, 1], [2, 1]])
  })
})
