import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../types'
import { isEmptyScene, nextOptionName, optionBase, optionNumber, optionsOf } from './projectOptions'

const p = (id: number, name: string): ProjectSummary => ({ id, name, updated_at: '' })

describe('project options', () => {
  it('splits a name into base and option number', () => {
    expect(optionBase('דירה בתל אביב – אפשרות 3')).toBe('דירה בתל אביב')
    expect(optionNumber('דירה בתל אביב – אפשרות 3')).toBe(3)
    expect(optionBase('דירה')).toBe('דירה')
    expect(optionNumber('דירה')).toBe(1) // the original is option 1
  })

  it('groups only the saved variants of the same plan, in order', () => {
    const all = [p(1, 'דירה – אפשרות 3'), p(2, 'אחרת'), p(3, 'דירה'), p(4, 'דירה – אפשרות 2')]
    expect(optionsOf('דירה – אפשרות 2', all).map((x) => x.id)).toEqual([3, 4, 1])
  })

  it('names the next option one above the highest in use, even with gaps', () => {
    expect(nextOptionName('דירה', [p(1, 'דירה')])).toBe('דירה – אפשרות 2')
    expect(nextOptionName('דירה – אפשרות 2', [p(1, 'דירה'), p(2, 'דירה – אפשרות 2'), p(3, 'דירה – אפשרות 5')])).toBe('דירה – אפשרות 6')
    expect(nextOptionName('', [])).toBe('פרויקט – אפשרות 2')
  })

  it('does not autosave an empty workspace', () => {
    expect(isEmptyScene({ floorplanUrl: null, walls: [], openings: [], placedItems: [] })).toBe(true)
    expect(isEmptyScene({ floorplanUrl: '/static/floorplans/a.png', walls: [], openings: [], placedItems: [] })).toBe(false)
    expect(isEmptyScene({ floorplanUrl: null, walls: [{}], openings: [], placedItems: [] })).toBe(false)
  })
})

describe('option labels', () => {
  it('reads, sets and clears a label without losing the number or the plan', async () => {
    const { optionLabel, withOptionLabel } = await import('./projectOptions')
    expect(optionLabel('דירה – אפשרות 2 · ספה פינתית')).toBe('ספה פינתית')
    expect(optionNumber('דירה – אפשרות 2 · ספה פינתית')).toBe(2)
    expect(optionBase('דירה – אפשרות 2 · ספה פינתית')).toBe('דירה')
    expect(withOptionLabel('דירה', 'מקורי')).toBe('דירה – אפשרות 1 · מקורי')
    expect(withOptionLabel('דירה – אפשרות 1 · מקורי', '')).toBe('דירה')
    expect(withOptionLabel('דירה – אפשרות 3', 'זול')).toBe('דירה – אפשרות 3 · זול')
    const all = [p(1, 'דירה – אפשרות 1 · מקורי'), p(2, 'דירה – אפשרות 2')]
    expect(optionsOf('דירה – אפשרות 2', all).map((x) => x.id)).toEqual([1, 2])
    expect(nextOptionName('דירה – אפשרות 1 · מקורי', all)).toBe('דירה – אפשרות 3')
  })
})

describe('comparing options', () => {
  it('totals, category sums and only the products that differ', async () => {
    const { compareOptions } = await import('./optionCompare')
    const item = (id: string, productId: number, price: number, category: string, purchased = false) =>
      ({ id, productId, priceIls: price, category, title: `p${productId}`, purchased, xCm: 0, zCm: 0, rotationDeg: 0, storeName: '', productUrl: '', widthCm: 1, depthCm: 1, heightCm: 1, imageUrl: '' }) as never
    const a = [item('1', 1, 3000, 'sofa'), item('2', 2, 500, 'bed', true), item('3', 9, 0, 'other')]
    const b = [item('4', 3, 2000, 'sofa'), item('5', 2, 500, 'bed', true), item('6', 2, 500, 'bed')]
    const c = compareOptions([
      { id: 1, name: 'A', items: a },
      { id: 2, name: 'B', items: b },
    ])
    expect(c.totals).toEqual([
      { total: 3500, remaining: 3000, count: 3 },
      { total: 3000, remaining: 2500, count: 3 },
    ])
    expect(c.categories[0]).toEqual({ category: 'sofa', amounts: [3000, 2000] })
    expect(c.differences.map((d) => [d.productId, d.qty])).toEqual([
      [1, [1, 0]],
      [3, [0, 1]],
      [2, [1, 2]],
      [9, [1, 0]],
    ])
    expect(c.sharedCount).toBe(0)
  })
})
