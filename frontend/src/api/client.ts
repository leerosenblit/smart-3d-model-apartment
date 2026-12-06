import type {
  DetectedWall,
  FloorplanUploadResult,
  IngestResult,
  ModelStatusInfo,
  Product,
  ProductInput,
  ProjectRead,
  ProjectSummary,
  RoomHint,
  SceneState,
} from '../types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// --- backend availability -------------------------------------------------------------------------------------
// The API takes a few seconds to boot and restarts when its code changes. A request that finds it down (the dev
// proxy answers 503 + `x-backend-down`, or the fetch itself fails) is retried with a growing delay instead of
// failing, so the app just waits and carries on once the API is back.
const RETRY_WINDOW_MS = 60_000
let waiters = 0
const waitListeners = new Set<() => void>()
/** True while at least one request is waiting for the API to come back. */
export const isWaitingForBackend = (): boolean => waiters > 0
export function onBackendWaitChange(cb: () => void): () => void {
  waitListeners.add(cb)
  return () => void waitListeners.delete(cb)
}
const setWaiters = (d: number) => {
  waiters += d
  waitListeners.forEach((cb) => cb())
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `true` when the request never reached the API (so repeating it, even a POST, cannot double-apply it). */
const neverArrived = (res: Response): boolean => res.status === 503 && res.headers.get('x-backend-down') === '1'

async function fetchWithRetry(path: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase()
  const started = Date.now()
  let waiting = false
  try {
    for (let attempt = 0; ; attempt++) {
      let res: Response | null = null
      try {
        res = await fetch(path, init)
      } catch {
        // the dev server itself is unreachable: only reads are safe to repeat
        if (method !== 'GET') throw new ApiError(0, 'אין חיבור לשרת')
      }
      if (res && !neverArrived(res)) return res
      if (Date.now() - started > RETRY_WINDOW_MS) {
        if (res) return res
        throw new ApiError(0, 'אין חיבור לשרת')
      }
      if (!waiting) {
        waiting = true
        setWaiters(1)
      }
      await sleep(Math.min(500 + attempt * 250, 2500))
    }
  } finally {
    if (waiting) setWaiters(-1)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithRetry(path, init)
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail ?? body)
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, detail || `שגיאה ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export interface ProductFilters {
  search?: string
  category?: string
  store_name?: string
  color?: string
  product_url?: string
  max_width_cm?: number
  max_depth_cm?: number
  max_price_ils?: number
  sort_by?: string
  limit?: number
}

export const api = {
  // products
  listProducts(filters: ProductFilters = {}): Promise<Product[]> {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== '' && v !== null) q.set(k, String(v))
    }
    return request(`/api/products?${q.toString()}`)
  },
  getProduct: (id: number): Promise<Product> => request(`/api/products/${id}`),
  createProduct: (p: ProductInput): Promise<Product> => request('/api/products', json('POST', p)),
  deleteProduct: (id: number): Promise<void> => request(`/api/products/${id}`, { method: 'DELETE' }),
  listStores: (): Promise<string[]> => request('/api/products/stores'),
  ingestBatch: (urls: string[]): Promise<IngestResult[]> =>
    request('/api/products/ingest-batch', json('POST', { urls })),

  // lazy 3D
  generate3d: (id: number, force = false): Promise<ModelStatusInfo> =>
    request(`/api/products/${id}/generate-3d${force ? '?force=true' : ''}`, { method: 'POST' }),
  status3d: (id: number): Promise<ModelStatusInfo> => request(`/api/products/${id}/3d-status`),

  // optional push of the shopping list to the user's Google Sheet (through their Apps Script web app)
  pushSheet: (body: { url: string; token: string; sheet: string; header: string[]; rows: (string | number)[][] }): Promise<{
    ok: boolean
    rows: number
    sheet_url: string | null
    error: string | null
  }> => request('/api/sheets/push', json('POST', body)),

  // projects
  listProjects: (): Promise<ProjectSummary[]> => request('/api/projects'),
  getProject: (id: number): Promise<ProjectRead> => request(`/api/projects/${id}`),
  createProject(body: {
    name: string
    floorplan_image_url: string | null
    pixels_per_cm: number | null
    scene: SceneState
  }): Promise<ProjectRead> {
    return request('/api/projects', json('POST', body))
  },
  updateProject(
    id: number,
    body: { name: string; floorplan_image_url: string | null; pixels_per_cm: number | null; scene: SceneState },
  ): Promise<ProjectRead> {
    return request(`/api/projects/${id}`, json('PUT', body))
  },
  deleteProject: (id: number): Promise<void> => request(`/api/projects/${id}`, { method: 'DELETE' }),

  // floorplans
  uploadFloorplan(file: File): Promise<FloorplanUploadResult> {
    const fd = new FormData()
    fd.append('file', file)
    return request('/api/floorplans/upload', { method: 'POST', body: fd })
  },
  detectWalls: (
    url: string,
    pixelsPerCm: number | null,
  ): Promise<{ walls: DetectedWall[]; room_hints: RoomHint[]; pixels_per_cm: number | null; scale_estimated: boolean }> =>
    request('/api/floorplans/detect-walls', json('POST', { url, pixels_per_cm: pixelsPerCm })),
}
