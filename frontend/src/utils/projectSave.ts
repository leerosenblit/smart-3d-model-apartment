// Autosave + "options" (several saved variants of the same plan). All saves go through ONE queue, so two saves
// can never race and create the same project twice, and a project switch always waits for the pending save.
import { ApiError, api } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import type { AppState } from '../store/useAppStore'
import { isEmptyScene, nextOptionName } from './projectOptions'

export const LAST_PROJECT_KEY = 'roomcraft:lastProjectId'
const RESTORE_ATTEMPTS = 8

type Body = Parameters<typeof api.createProject>[0]

export function projectBody(s: AppState): Body {
  return {
    name: s.projectName.trim() || 'פרויקט ללא שם',
    floorplan_image_url: s.floorplanUrl,
    pixels_per_cm: s.pixelsPerCm,
    scene: {
      ceilingHeightCm: s.ceilingHeightCm,
      walls: s.walls,
      openings: s.openings,
      placedItems: s.placedItems,
      roomStyles: s.roomStyles,
      northDeg: s.northDeg,
    },
  }
}

let queue: Promise<unknown> = Promise.resolve()
let lastSavedSig = ''

/** Remember the current state as already stored (call right after loading / resetting a project). */
export function markSaved(): void {
  const s = useAppStore.getState()
  lastSavedSig = s.projectId != null && !isEmptyScene(s) ? JSON.stringify(projectBody(s)) : ''
  s.setSaveStatus(s.projectId != null ? 'saved' : 'idle', s.projectId != null ? Date.now() : null)
}

function rememberId(id: number | null): void {
  try {
    if (id == null) localStorage.removeItem(LAST_PROJECT_KEY)
    else localStorage.setItem(LAST_PROJECT_KEY, String(id))
  } catch {
    /* storage unavailable (private mode): autosave still works, only the reload restore is lost */
  }
}

async function runSave(force: boolean): Promise<void> {
  const s = useAppStore.getState()
  if (isEmptyScene(s)) return
  const body = projectBody(s)
  const sig = JSON.stringify(body)
  if (!force && s.projectId != null && sig === lastSavedSig) {
    if (s.saveStatus !== 'saved') s.setSaveStatus('saved', s.lastSavedAt ?? Date.now())
    return
  }
  s.setSaveStatus('saving')
  try {
    const p = s.projectId != null ? await api.updateProject(s.projectId, body) : await api.createProject(body)
    const now = useAppStore.getState()
    if (now.projectId === s.projectId) {
      lastSavedSig = sig
      if (s.projectId == null) now.setProjectId(p.id)
      rememberId(p.id)
    }
    useAppStore.getState().setSaveStatus('saved', Date.now())
  } catch (e) {
    useAppStore.getState().setSaveStatus('error')
    if (force) throw e
  }
}

/** Save the current plan now (skipped when nothing changed, unless `force`). Resolves after the save finished. */
export function flushSave(force = false): Promise<void> {
  const run = queue.then(() => runSave(force))
  queue = run.catch(() => undefined)
  return run
}

/** Show a stored project and mark it saved; walls the store joined while loading are written back right away. */
function showLoaded(p: Parameters<AppState['loadProject']>[0]): void {
  useAppStore.getState().loadProject(p)
  markSaved()
  if (useAppStore.getState().walls.length !== (p.scene.walls ?? []).length) void flushSave(true).catch(() => undefined)
}

/** Save the current plan, then replace it with project `id`. Returns the opened project's name. */
export async function openProject(id: number): Promise<string> {
  await flushSave()
  const p = await api.getProject(id)
  showLoaded(p)
  rememberId(p.id)
  return p.name
}

/** The open project was deleted: keep the workspace as an unsaved plan (the next change saves it as a new project). */
export function forgetCurrentProject(): void {
  useAppStore.getState().setProjectId(null)
  markSaved()
  rememberId(null)
}

/** Save the current plan, then start an empty one. */
export async function startNewProject(): Promise<void> {
  await flushSave()
  useAppStore.getState().resetProject()
  markSaved()
  rememberId(null)
}

/** Keep the current plan as it is and continue on a copy named "<plan> – אפשרות N". Returns the new name. */
export async function saveAsNewOption(): Promise<string> {
  await flushSave()
  const run = queue.then(async () => {
    const s = useAppStore.getState()
    const name = nextOptionName(s.projectName, await api.listProjects())
    const p = await api.createProject({ ...projectBody(s), name })
    useAppStore.getState().setProjectId(p.id)
    useAppStore.getState().setProjectName(name)
    markSaved()
    rememberId(p.id)
    return name
  })
  queue = run.catch(() => undefined)
  return run
}

/** The project that was open before a reload comes back automatically (only into an empty workspace). */
let restored = false
export async function restoreLastProject(): Promise<void> {
  if (restored) return
  restored = true
  let id: number | null = null
  try {
    id = Number(localStorage.getItem(LAST_PROJECT_KEY)) || null
  } catch {
    return
  }
  if (id == null || !isEmptyScene(useAppStore.getState())) return
  // the backend may still be starting (the page often opens before the API is up): retry instead of giving up
  for (let attempt = 0; attempt < RESTORE_ATTEMPTS; attempt++) {
    try {
      const p = await api.getProject(id)
      if (!isEmptyScene(useAppStore.getState())) return // the user started working while it loaded
      showLoaded(p)
      return
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        rememberId(null) // the project was deleted: forget it
        return
      }
      await new Promise((r) => setTimeout(r, 1000 + attempt * 1000))
    }
  }
  // still unreachable: keep the remembered id so the next reload tries again
}

/**
 * After fixing the walls of one option (say, after measuring the flat), give every other option of the plan the same
 * walls, openings, room names / floors, ceiling height, north and floorplan. Their furniture is left as it is.
 * Returns how many options were updated.
 */
export async function applyLayoutToOptions(ids: number[]): Promise<number> {
  await flushSave()
  const s = useAppStore.getState()
  let n = 0
  for (const id of ids) {
    if (id === s.projectId) continue
    const p = await api.getProject(id)
    await api.updateProject(id, {
      name: p.name,
      floorplan_image_url: s.floorplanUrl,
      pixels_per_cm: s.pixelsPerCm,
      scene: {
        ...p.scene,
        ceilingHeightCm: s.ceilingHeightCm,
        walls: s.walls,
        openings: s.openings,
        roomStyles: s.roomStyles,
        northDeg: s.northDeg,
      },
    })
    n++
  }
  return n
}
