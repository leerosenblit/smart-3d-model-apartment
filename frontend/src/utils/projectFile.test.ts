import { describe, expect, it } from 'vitest'
import { parseProjectFile } from './projectFile'

const wall = { id: 'w1', x1: 0, y1: 0, x2: 100, y2: 0, thicknessCm: 10 }

describe('project files', () => {
  it('accepts a bare API body and fills defaults', () => {
    const p = parseProjectFile({ name: ' דירה ', scene: { walls: [wall], openings: [{ id: 'o', wallId: 'w1' }, { id: 'x', wallId: 'gone' }] } })
    expect(p.name).toBe('דירה')
    expect(p.scene.ceilingHeightCm).toBe(270)
    expect(p.scene.openings).toHaveLength(1) // openings on missing walls are dropped
    expect(p.scene.placedItems).toEqual([])
    expect(p.floorplan_image_data).toBeNull()
  })

  it('prefers the embedded floorplan over a foreign server path', () => {
    const p = parseProjectFile({
      format: 'roomcraft-project',
      version: 1,
      name: 'x',
      floorplan_image_url: '/static/floorplans/abc.png',
      floorplan_image_data: 'data:image/png;base64,AAAA',
      pixels_per_cm: 1.5,
      scene: { walls: [wall] },
    })
    expect(p.floorplan_image_url).toBeNull()
    expect(p.floorplan_image_data).toMatch(/^data:image\/png/)
    expect(p.pixels_per_cm).toBe(1.5)
  })

  it('rejects files without valid walls', () => {
    expect(() => parseProjectFile({ name: 'x' })).toThrow()
    expect(() => parseProjectFile({ scene: { walls: [{ id: 'w', x1: 'a' }] } })).toThrow()
    expect(() => parseProjectFile(null)).toThrow()
  })
})
