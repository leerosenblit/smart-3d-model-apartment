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
