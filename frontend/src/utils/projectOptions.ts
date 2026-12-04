import type { ProjectSummary } from '../types'

/** A saved "option" is an ordinary project named "<base> – אפשרות N"; the original (no suffix) counts as option 1. */
const OPTION_SUFFIX = /\s*[–-]\s*אפשרות\s*(\d+)\s*$/

export const optionBase = (name: string): string => name.replace(OPTION_SUFFIX, '').trim()

export function optionNumber(name: string): number {
  const m = OPTION_SUFFIX.exec(name)
  return m ? Number(m[1]) : 1
}

/** Every saved project that belongs to the same plan as `name`, ordered by option number. */
export function optionsOf(name: string, all: ProjectSummary[]): ProjectSummary[] {
  const base = optionBase(name)
  return all.filter((p) => optionBase(p.name) === base).sort((a, b) => optionNumber(a.name) - optionNumber(b.name))
}

/** Name for the next option of this plan: one more than the highest number in use. */
export function nextOptionName(name: string, all: ProjectSummary[]): string {
  const base = optionBase(name) || 'פרויקט'
  const used = optionsOf(name, all).map((p) => optionNumber(p.name))
  return `${base} – אפשרות ${Math.max(1, ...used) + 1}`
}

/** Nothing worth saving yet: no floorplan, walls, openings or furniture. */
export function isEmptyScene(s: { floorplanUrl: string | null; walls: unknown[]; openings: unknown[]; placedItems: unknown[] }): boolean {
  return !s.floorplanUrl && s.walls.length + s.openings.length + s.placedItems.length === 0
}
