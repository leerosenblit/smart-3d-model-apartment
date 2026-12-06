// Project files: export the current project as one self-contained .json (floorplan image embedded) and
// import such a file — or a bare API project body — as a NEW saved project. Lets people share a design
// without copying the SQLite database.
import { api } from '../api/client'
import { useAppStore } from '../store/useAppStore'
import type { ProjectRead, SceneState } from '../types'
import { flushSave, openProject, projectBody } from './projectSave'

export const PROJECT_FILE_FORMAT = 'roomcraft-project'

export interface ProjectBody {
  name: string
  floorplan_image_url: string | null
  pixels_per_cm: number | null
  scene: SceneState
}

export interface ProjectFile extends ProjectBody {
  format: typeof PROJECT_FILE_FORMAT
  version: 1
  /** the floorplan image as a data: URL, so the file works on another machine */
  floorplan_image_data?: string | null
}

/** The current editor state as an API project body. */
export const currentProjectBody = (): ProjectBody => projectBody(useAppStore.getState())

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * Validate and normalise a parsed project file. Accepts our export format, a ProjectRead from the API,
 * or a bare `{ name, scene }` body. Throws an Error with a Hebrew message when the content is unusable.
 */
export function parseProjectFile(data: unknown): ProjectBody & { floorplan_image_data: string | null } {
  if (!data || typeof data !== 'object') throw new Error('הקובץ אינו פרויקט תקין')
  const d = data as Record<string, unknown>
  const scene = d.scene as Record<string, unknown> | undefined
  if (!scene || typeof scene !== 'object' || !Array.isArray(scene.walls)) throw new Error('בקובץ אין סצנה עם קירות')
  const walls = (scene.walls as Record<string, unknown>[]).filter(
    (w) => w && typeof w.id === 'string' && num(w.x1) && num(w.y1) && num(w.x2) && num(w.y2) && num(w.thicknessCm),
  )
  if (walls.length !== scene.walls.length) throw new Error('חלק מהקירות בקובץ אינם תקינים')
  const ids = new Set(walls.map((w) => w.id as string))
  const openings = Array.isArray(scene.openings)
    ? (scene.openings as Record<string, unknown>[]).filter((o) => o && ids.has(o.wallId as string))
    : []
  const image = typeof d.floorplan_image_data === 'string' && d.floorplan_image_data.startsWith('data:image/') ? d.floorplan_image_data : null
  return {
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'פרויקט מיובא',
    // a server path from another machine is meaningless here; the embedded image (if any) is re-uploaded
    floorplan_image_url: image ? null : typeof d.floorplan_image_url === 'string' ? d.floorplan_image_url : null,
    pixels_per_cm: num(d.pixels_per_cm) && d.pixels_per_cm > 0 ? d.pixels_per_cm : null,
    floorplan_image_data: image,
    scene: {
      ceilingHeightCm: num(scene.ceilingHeightCm) ? scene.ceilingHeightCm : 270,
      walls: walls as unknown as SceneState['walls'],
      openings: openings as unknown as SceneState['openings'],
      placedItems: (Array.isArray(scene.placedItems) ? scene.placedItems : []) as SceneState['placedItems'],
      roomStyles: (Array.isArray(scene.roomStyles) ? scene.roomStyles : []) as SceneState['roomStyles'],
      northDeg: num(scene.northDeg) ? scene.northDeg : 0,
    },
  }
}

async function imageAsDataUrl(url: string): Promise<string | null> {
  try {
    const blob = await (await fetch(url)).blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(typeof r.result === 'string' ? r.result : null)
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

const safeFileName = (name: string): string => (name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'project').slice(0, 80)

/** Download the current project as a .json file. */
export async function exportProjectFile(): Promise<void> {
  const body = currentProjectBody()
  const file: ProjectFile = {
    format: PROJECT_FILE_FORMAT,
    version: 1,
    ...body,
    floorplan_image_data: body.floorplan_image_url ? await imageAsDataUrl(body.floorplan_image_url) : null,
  }
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${safeFileName(body.name)}.roomcraft.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Import a project file as a new saved project and open it. */
export async function importProjectFile(file: File): Promise<ProjectRead> {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('הקובץ אינו JSON תקין')
  }
  const parsed = parseProjectFile(data)
  await flushSave() // keep the plan that is open now
  let floorplanUrl = parsed.floorplan_image_url
  if (parsed.floorplan_image_data) {
    const blob = await (await fetch(parsed.floorplan_image_data)).blob()
    const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
    const up = await api.uploadFloorplan(new File([blob], `floorplan.${ext}`, { type: blob.type }))
    floorplanUrl = up.url
  }
  const created = await api.createProject({
    name: parsed.name,
    floorplan_image_url: floorplanUrl,
    pixels_per_cm: parsed.pixels_per_cm,
    scene: parsed.scene,
  })
  await openProject(created.id) // loads it, marks it saved and remembers it as the last project
  return created
}
