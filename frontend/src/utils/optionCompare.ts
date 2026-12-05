// Side-by-side numbers for the saved options of one plan: budget, what is left to buy, and which products differ.
import type { PlacedItem } from '../types'
import { buildBom } from './csv'

export interface OptionScene {
  id: number
  name: string
  items: PlacedItem[]
}

export interface OptionTotals {
  total: number
  /** still to buy (not ticked as bought) */
  remaining: number
  count: number
}

export interface CategoryRow {
  category: string
  amounts: number[]
}

export interface ProductRow {
  productId: number
  title: string
  unitPrice: number
  qty: number[]
}

export interface OptionComparison {
  totals: OptionTotals[]
  categories: CategoryRow[]
  /** products whose quantity is not the same in every option, most expensive difference first */
  differences: ProductRow[]
  /** products that appear the same in every option */
  sharedCount: number
}

export function compareOptions(options: OptionScene[]): OptionComparison {
  const boms = options.map((o) => buildBom(o.items))
  const totals = boms.map((lines) => ({
    total: lines.reduce((s, l) => s + l.subtotal, 0),
    remaining: lines.filter((l) => !l.purchased).reduce((s, l) => s + l.subtotal, 0),
    count: lines.reduce((s, l) => s + l.qty, 0),
  }))
  const cats = new Map<string, number[]>()
  const prods = new Map<number, ProductRow>()
  boms.forEach((lines, i) => {
    for (const l of lines) {
      const c = cats.get(l.category) ?? options.map(() => 0)
      c[i] += l.subtotal
      cats.set(l.category, c)
      const p = prods.get(l.productId) ?? { productId: l.productId, title: l.title, unitPrice: l.unitPrice, qty: options.map(() => 0) }
      p.qty[i] += l.qty
      prods.set(l.productId, p)
    }
  })
  const rows = [...prods.values()]
  const differs = (r: ProductRow) => r.qty.some((q) => q !== r.qty[0])
  const spread = (r: ProductRow) => (Math.max(...r.qty) - Math.min(...r.qty)) * r.unitPrice
  return {
    totals,
    categories: [...cats.entries()]
      .map(([category, amounts]) => ({ category, amounts }))
      .sort((a, b) => Math.max(...b.amounts) - Math.max(...a.amounts)),
    differences: rows.filter(differs).sort((a, b) => spread(b) - spread(a)),
    sharedCount: rows.filter((r) => !differs(r)).length,
  }
}
