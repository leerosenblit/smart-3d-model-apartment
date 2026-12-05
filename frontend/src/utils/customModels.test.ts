import { describe, expect, it } from 'vitest'
import { BED_WALNUT, isBuiltInModel, NIGHTSTAND_URL, paintOptionsFor, VINTAGE_CABINET_URL } from './customModels'

describe('repaintable pieces', () => {
  it('offers the bed walnut for the nightstand, with white pulls and white fronts by default', () => {
    const o = paintOptionsFor({ productUrl: NIGHTSTAND_URL })!
    expect(o.presets.find((p) => p.color === BED_WALNUT)?.name).toContain('אגוז שחור')
    expect(o.presets[0].color).toBeNull() // the original oak comes first
    expect(o.defaults).toMatchObject({ color: null, frontColor: null, hardware: 'white' })
  })

  it('lets the nightstand drawers take their own colour, walnut included, white by default', () => {
    const fronts = paintOptionsFor({ productUrl: NIGHTSTAND_URL })!.fronts!
    expect(fronts.presets[0]).toEqual({ name: 'לבן מקורי', color: null })
    expect(fronts.presets.some((p) => p.color === BED_WALNUT)).toBe(true)
    expect(paintOptionsFor({ productUrl: VINTAGE_CABINET_URL })!.fronts).toBeUndefined()
  })

  it('keeps the vintage cabinet choices as they were', () => {
    const o = paintOptionsFor({ productUrl: VINTAGE_CABINET_URL })!
    expect(o.hardware).toEqual(['brass', 'black', 'gold'])
    expect(o.toggles.map((t) => t.key)).toEqual(['twoTone'])
  })

  it('draws both with built-in models and leaves other products alone', () => {
    expect(isBuiltInModel({ productUrl: NIGHTSTAND_URL })).toBe(true)
    expect(isBuiltInModel({ productUrl: 'https://shop.example/nightstand' })).toBe(false)
    expect(paintOptionsFor({ productUrl: 'https://shop.example/nightstand' })).toBeUndefined()
  })
})
