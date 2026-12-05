import { describe, expect, it } from 'vitest'
import { compassName, israelLocalToUtc, israelOffsetHours, sunDirection, sunPosition } from './sun'

describe('sun position in Beer Yaakov', () => {
  it('summer solstice, solar noon: high in the south', () => {
    const p = sunPosition(israelLocalToUtc('2026-06-21', 12 + 43 / 60))
    expect(p.elevation).toBeGreaterThan(80.5)
    expect(p.elevation).toBeLessThan(82.5)
  })
  it('winter solstice, solar noon: about 34.6° above due south', () => {
    const p = sunPosition(israelLocalToUtc('2026-12-21', 11 + 42 / 60))
    expect(p.elevation).toBeCloseTo(34.6, 0)
    expect(Math.abs(p.azimuth - 180)).toBeLessThan(2)
  })
  it('rises in the east-north-east in June, below the horizon at night', () => {
    const am = sunPosition(israelLocalToUtc('2026-06-21', 7))
    expect(am.azimuth).toBeGreaterThan(70)
    expect(am.azimuth).toBeLessThan(90)
    expect(sunPosition(israelLocalToUtc('2026-06-21', 23)).elevation).toBeLessThan(0)
  })
})

describe('clock and directions', () => {
  it('summer time runs from the Friday before the last Sunday of March to the last Sunday of October', () => {
    expect(israelOffsetHours(2026, 2, 26, 12)).toBe(2)
    expect(israelOffsetHours(2026, 2, 27, 12)).toBe(3) // Friday 27 March 2026
    expect(israelOffsetHours(2026, 9, 24, 12)).toBe(3)
    expect(israelOffsetHours(2026, 9, 25, 12)).toBe(2) // last Sunday of October 2026
    expect(israelLocalToUtc('2026-07-01', 12).toISOString()).toBe('2026-07-01T09:00:00.000Z')
  })
  it('a sun due south on a plan whose up is north shines from +z (down the plan)', () => {
    const [x, y, z] = sunDirection(180, 0, 0)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0)
    expect(z).toBeCloseTo(1)
    // north 90° clockwise from up (north = plan right): an eastern sun comes from below on the plan (+z)
    expect(sunDirection(90, 0, 90)[2]).toBeCloseTo(1)
    expect(compassName(200)).toBe('דרום')
  })
})
