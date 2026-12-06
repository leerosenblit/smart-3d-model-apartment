import { create } from 'zustand'
import type {
  DetectedWall,
  FixtureKind,
  KitchenFinish,
  ModelState,
  Opening,
  OpeningKind,
  PlacedItem,
  Product,
  RoomStyle,
  SceneState,
  Selection,
  Tool,
  ViewMode,
  Wall,
} from '../types'
import { uid } from '../utils/format'
import { fitIntoKitchenGap } from '../utils/kitchenGap'
import { joinStraightWalls, wallDir, wallLength } from '../utils/geometry'
import { fixtureItem, isKitchenModule } from '../utils/kitchenPieces'

export const DEFAULT_CEILING_CM = 270
export const DEFAULT_WALL_THICKNESS_CM = 15
const HISTORY_LIMIT = 100

export const OPENING_DEFAULTS: Record<OpeningKind, { widthCm: number; heightCm: number; sillCm: number }> = {
  door: { widthCm: 90, heightCm: 210, sillCm: 0 },
  window: { widthCm: 120, heightCm: 120, sillCm: 90 },
  // always open to the ceiling, whatever the ceiling height (heightCm is not used for it)
  passage: { widthCm: 100, heightCm: 270, sillCm: 0 },
}

/** Under-counter kitchen modules carry their own slice of worktop: deleting one leaves that slice in place. */
const WORKTOP_MODULES = new Set<FixtureKind>(['kitchen_base', 'kitchen_drawers', 'kitchen_sink', 'kitchen_dishwasher', 'kitchen_oven'])

/** The worktop slices left behind when these items are deleted. */
function keptWorktops(items: PlacedItem[], ids: Set<string>): PlacedItem[] {
  return items
    .filter((i) => ids.has(i.id) && i.fixture && WORKTOP_MODULES.has(i.fixture))
    .map((i) => ({
      ...i,
      id: uid('item'),
      fixture: 'kitchen_gap' as const,
      title: 'שיש מעל חלל פנוי',
      tint: undefined,
      paint: undefined,
      elevationCm: 0,
    }))
}

export interface Toast {
  id: string
  message: string
  kind: 'info' | 'error' | 'success'
}

export interface CatalogFilters {
  search: string
  category: string
  maxWidthCm: string
  maxPriceIls: string
  sortBy: string
  /** exact store name ('' = all stores) */
  store: string
  /** colour key from COLOR_SWATCHES ('' = any colour) */
  color: string
}

const emptyScene = (): SceneState & { northDeg: number } => ({
  ceilingHeightCm: DEFAULT_CEILING_CM,
  walls: [],
  openings: [],
  placedItems: [],
  roomStyles: [],
  northDeg: 0,
})

const sceneOf = (s: AppState): SceneState & { northDeg: number } => ({
  ceilingHeightCm: s.ceilingHeightCm,
  walls: s.walls,
  openings: s.openings,
  placedItems: s.placedItems,
  roomStyles: s.roomStyles,
  northDeg: s.northDeg,
})

export interface SunSettings {
  on: boolean
  date: string
  hour: number
}

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

export interface AppState {
  // project / floorplan
  projectId: number | null
  projectName: string
  /** autosave state shown next to the save button */
  saveStatus: SaveStatus
  lastSavedAt: number | null
  floorplanUrl: string | null
  floorplanSize: { w: number; h: number } | null
  floorplanOpacity: number
  floorplanLocked: boolean
  floorplanVisible: boolean
  pixelsPerCm: number | null
  /** true when pixelsPerCm was guessed automatically (not calibrated by the user) */
  scaleEstimated: boolean

  // scene (single source of truth for 2D + 3D; centimeters)
  ceilingHeightCm: number
  walls: Wall[]
  openings: Opening[]
  placedItems: PlacedItem[]
  roomStyles: RoomStyle[]
  /** plan orientation: north is this many degrees clockwise from the plan's up */
  northDeg: number
  /** sun simulation in the 3D view (view state, not saved): on/off, local date (YYYY-MM-DD) and clock hour */
  sun: SunSettings

  // ui
  selected: Selection
  /** Ctrl/Cmd+click group of placed items (2+ ids, `selected` is the last one clicked); empty otherwise */
  selectedItemIds: string[]
  tool: Tool
  viewMode: ViewMode
  openingKind: OpeningKind
  newWallThicknessCm: number
  /** footprint of new columns / pillars (a column is a short, thick wall) */
  columnSizeCm: { w: number; d: number }
  orthoSnap: boolean
  gridSnap: boolean
  showFloors: boolean
  /** furnish rooms from the catalog automatically after walls are detected */
  autoFurnish: boolean
  toasts: Toast[]

  // catalog
  products: Product[]
  productsLoading: boolean
  catalogFilters: CatalogFilters
  modelStates: Record<number, ModelState>

  // history
  past: SceneState[]
  future: SceneState[]
  lastHistoryKey: string | null
  lastHistoryAt: number

  // actions
  setProjectName: (name: string) => void
  setProjectId: (id: number | null) => void
  setSaveStatus: (status: SaveStatus, savedAt?: number | null) => void
  setFloorplan: (url: string | null, size?: { w: number; h: number } | null) => void
  setFloorplanSize: (size: { w: number; h: number } | null) => void
  setFloorplanOpacity: (v: number) => void
  setFloorplanLocked: (v: boolean) => void
  setFloorplanVisible: (v: boolean) => void
  setPixelsPerCm: (v: number | null) => void
  setEstimatedScale: (v: number) => void

  setTool: (t: Tool) => void
  setViewMode: (v: ViewMode) => void
  setSelected: (s: Selection) => void
  /** Click on a placed item: `additive` (Ctrl/Cmd) toggles it in the group; a plain click keeps the group when the item is in it */
  selectItem: (id: string, additive: boolean) => void
  setOpeningKind: (k: OpeningKind) => void
  setNewWallThickness: (v: number) => void
  setColumnSize: (v: { w: number; d: number }) => void
  setOrthoSnap: (v: boolean) => void
  setGridSnap: (v: boolean) => void
  setShowFloors: (v: boolean) => void
  setAutoFurnish: (v: boolean) => void
  /** Add many items as ONE undo step (optionally replacing all existing furniture). */
  addPlacedItems: (items: PlacedItem[], replace?: boolean) => void
  /** Replace the style at `index` (or append when null). */
  upsertRoomStyle: (index: number | null, style: RoomStyle, key?: string) => void
  /** Replace all room styles (no extra undo entry: used right after wall detection). */
  setRoomStyles: (styles: RoomStyle[]) => void
  /** Give every room the same floor (clears per-room names' positions only for rooms listed). */
  setAllRoomMaterials: (points: { x: number; y: number; name?: string }[], material: RoomStyle['material']) => void

  /** Push one undo entry. Pass a key to coalesce rapid edits (sliders, number inputs). */
  pushHistory: (key?: string) => void
  undo: () => void
  redo: () => void

  setCeilingHeight: (cm: number) => void
  setNorthDeg: (deg: number) => void
  setSun: (patch: Partial<SunSettings>) => void
  addWalls: (walls: Omit<Wall, 'id'>[]) => string[]
  updateWall: (id: string, patch: Partial<Omit<Wall, 'id'>>, key?: string) => void
  removeWall: (id: string) => void
  /** Move wall ends (e.g. a corner shared by several walls) in one step; openings keep their place in the room. */
  moveWallEnds: (moves: { id: string; end: 1 | 2; x: number; y: number }[], key?: string) => void
  /** Join walls that now continue another in a straight line into one (part of the current undo step). */
  joinWalls: (ids?: string[]) => void
  /** Add auto-detected walls (+ their openings) as ONE undo step. `replace` clears existing walls/openings first. */
  applyDetectedWalls: (walls: DetectedWall[], replace: boolean) => void
  addOpening: (o: Omit<Opening, 'id'>) => string
  updateOpening: (id: string, patch: Partial<Omit<Opening, 'id'>>, key?: string) => void
  removeOpening: (id: string) => void

  addItemFromProduct: (p: Product, xCm: number, zCm: number) => string
  /** Live move during a drag gesture (no history entry — call pushHistory() at drag start). */
  moveItemLive: (id: string, xCm: number, zCm: number) => void
  /** Move the selected item (and the rest of a Ctrl-selected group) by a few cm: arrow keys. Rapid presses are one undo step. */
  nudgeSelected: (dxCm: number, dzCm: number) => void
  setItemRotationLive: (id: string, deg: number) => void
  updateItem: (
    id: string,
    patch: Partial<Pick<PlacedItem, 'xCm' | 'zCm' | 'rotationDeg' | 'paint' | 'elevationCm' | 'tint' | 'widthCm' | 'depthCm' | 'heightCm' | 'finish'>>,
    key?: string,
  ) => void
  /** Give every fitted-kitchen module the same finish (worktop, handles, sink, tiles) and front colour, in one undo step. */
  setKitchenFinish: (finish: KitchenFinish, tint?: string) => void
  /** Add a preview-only fixture (e.g. a kitchen module) chosen by the user, and select it. */
  addFixture: (kind: FixtureKind, xCm: number, zCm: number, elevationCm?: number) => string
  /** Mark every placed copy of the given products as bought (or not yet) in one undo step. */
  setProductsPurchased: (productIds: number[], purchased: boolean) => void
  rotateItem90: (id: string) => void
  duplicateItem: (id: string) => string | null
  removeItem: (id: string) => void
  deleteSelected: () => void

  loadScene: (scene: SceneState) => void
  resetProject: () => void
  loadProject: (p: {
    id: number
    name: string
    floorplan_image_url: string | null
    pixels_per_cm: number | null
    scene: SceneState
  }) => void

  setProducts: (p: Product[]) => void
  setProductsLoading: (v: boolean) => void
  setCatalogFilters: (f: Partial<CatalogFilters>) => void
  upsertProductLocal: (p: Product) => void
  setModelState: (productId: number, s: ModelState) => void

  toast: (message: string, kind?: Toast['kind']) => void
  dismissToast: (id: string) => void
}

/**
 * Items that survive re-furnishing with `replace`: the user's own products, and fixtures the user placed by hand
 * (marked `auto: false`, e.g. kitchen modules from the 🍳 menu). Fixtures without the flag predate it and are rebuilt.
 */
export const keptOnReplace = (i: PlacedItem): boolean => !i.auto && (!i.fixture || i.auto === false)

export const useAppStore = create<AppState>((set, get) => ({
  projectId: null,
  projectName: 'פרויקט חדש',
  saveStatus: 'idle',
  lastSavedAt: null,
  floorplanUrl: null,
  floorplanSize: null,
  floorplanOpacity: 0.6,
  floorplanLocked: false,
  floorplanVisible: true,
  pixelsPerCm: null,
  scaleEstimated: false,

  ...emptyScene(),
  sun: { on: false, date: todayIso(), hour: 10 },

  selected: null, selectedItemIds: [],
  tool: 'select',
  viewMode: 'split',
  openingKind: 'door',
  newWallThicknessCm: DEFAULT_WALL_THICKNESS_CM,
  columnSizeCm: { w: 40, d: 40 },
  orthoSnap: true,
  gridSnap: true,
  showFloors: true,
  autoFurnish: true,
  toasts: [],

  products: [],
  productsLoading: false,
  catalogFilters: { search: '', category: '', maxWidthCm: '', maxPriceIls: '', sortBy: 'featured', store: '', color: '' },
  modelStates: {},

  past: [],
  future: [],
  lastHistoryKey: null,
  lastHistoryAt: 0,

  setProjectName: (name) => set({ projectName: name }),
  setProjectId: (id) => set({ projectId: id }),
  setSaveStatus: (saveStatus, savedAt) =>
    set((s) => ({ saveStatus, lastSavedAt: savedAt === undefined ? s.lastSavedAt : savedAt })),
  setFloorplan: (url, size = null) => set({ floorplanUrl: url, floorplanSize: size, floorplanVisible: true }),
  setFloorplanSize: (size) => set({ floorplanSize: size }),
  setFloorplanOpacity: (v) => set({ floorplanOpacity: v }),
  setFloorplanLocked: (v) => set({ floorplanLocked: v }),
  setFloorplanVisible: (v) => set({ floorplanVisible: v }),
  setPixelsPerCm: (v) => set({ pixelsPerCm: v, scaleEstimated: false }),
  setEstimatedScale: (v) => set({ pixelsPerCm: v, scaleEstimated: true }),

  setTool: (t) => set({ tool: t, ...(t !== 'select' ? { selected: null, selectedItemIds: [] } : {}) }),
  setViewMode: (v) => set({ viewMode: v }),
  setSelected: (s) => set({ selected: s, selectedItemIds: [] }),
  selectItem: (id, additive) =>
    set((s) => {
      const cur = s.selectedItemIds.length ? s.selectedItemIds : s.selected?.type === 'item' ? [s.selected.id] : []
      if (!additive) {
        if (cur.length > 1 && cur.includes(id)) return { selected: { type: 'item', id } } // keep the group to drag it
        return { selected: { type: 'item', id }, selectedItemIds: [] }
      }
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
      const primary = next.includes(id) ? id : next[next.length - 1]
      return { selected: primary ? { type: 'item', id: primary } : null, selectedItemIds: next.length > 1 ? next : [] }
    }),
  setOpeningKind: (k) => set({ openingKind: k }),
  setNewWallThickness: (v) => set({ newWallThicknessCm: v }),
  setColumnSize: (v) => set({ columnSizeCm: { w: Math.max(10, v.w), d: Math.max(10, v.d) } }),
  setOrthoSnap: (v) => set({ orthoSnap: v }),
  setGridSnap: (v) => set({ gridSnap: v }),
  setShowFloors: (v) => set({ showFloors: v }),
  setRoomStyles: (styles) => set({ roomStyles: styles }),
  setAutoFurnish: (v) => set({ autoFurnish: v }),
  addPlacedItems: (items, replace = false) => {
    get().pushHistory()
    // "replace" swaps out what the app placed itself (and the fixtures) but never the user's own hand-picked items
    set((s) => ({ placedItems: replace ? [...s.placedItems.filter(keptOnReplace), ...items] : [...s.placedItems, ...items], selected: null, selectedItemIds: [] }))
  },
  upsertRoomStyle: (index, style, key) => {
    get().pushHistory(key ?? 'roomstyle')
    set((s) => ({
      roomStyles:
        index === null || index < 0 || index >= s.roomStyles.length
          ? [...s.roomStyles, style]
          : s.roomStyles.map((r, i) => (i === index ? style : r)),
    }))
  },
  setAllRoomMaterials: (points, material) => {
    get().pushHistory()
    set((s) => ({
      roomStyles: points.map((p) => {
        const old = s.roomStyles.find((r) => Math.hypot(r.x - p.x, r.y - p.y) < 1)
        return { x: p.x, y: p.y, material, name: p.name ?? old?.name }
      }),
    }))
  },

  pushHistory: (key) => {
    const s = get()
    const now = Date.now()
    if (key && s.lastHistoryKey === key && now - s.lastHistoryAt < 900) {
      set({ lastHistoryAt: now })
      return
    }
    const past = [...s.past, sceneOf(s)].slice(-HISTORY_LIMIT)
    set({ past, future: [], lastHistoryKey: key ?? null, lastHistoryAt: now })
  },
  undo: () => {
    const s = get()
    const prev = s.past[s.past.length - 1]
    if (!prev) return
    set({
      ...prev,
      past: s.past.slice(0, -1),
      future: [sceneOf(s), ...s.future].slice(0, HISTORY_LIMIT),
      lastHistoryKey: null,
      selected: null, selectedItemIds: [],
    })
  },
  redo: () => {
    const s = get()
    const next = s.future[0]
    if (!next) return
    set({
      ...next,
      past: [...s.past, sceneOf(s)].slice(-HISTORY_LIMIT),
      future: s.future.slice(1),
      lastHistoryKey: null,
      selected: null, selectedItemIds: [],
    })
  },

  setNorthDeg: (deg) => {
    get().pushHistory('north')
    set({ northDeg: ((Math.round(deg) % 360) + 360) % 360 })
  },
  setSun: (patch) => set((s) => ({ sun: { ...s.sun, ...patch } })),
  setCeilingHeight: (cm) => {
    get().pushHistory('ceiling')
    set({ ceilingHeightCm: Math.max(150, Math.min(600, cm || DEFAULT_CEILING_CM)) })
  },

  addWalls: (walls) => {
    get().pushHistory()
    const created = walls.map((w) => ({ ...w, id: uid('wall') }))
    const ids = created.map((w) => w.id)
    set((s) => {
      // a wall drawn on from the end of another, in a straight line, becomes part of it
      const j = joinStraightWalls([...s.walls, ...created], s.openings, ids)
      return { walls: j.walls, openings: j.openings }
    })
    const left = new Set(get().walls.map((w) => w.id))
    return ids.filter((id) => left.has(id))
  },
  joinWalls: (ids) =>
    set((s) => {
      const j = joinStraightWalls(s.walls, s.openings, ids)
      if (!j.changed) return {}
      const sel = s.selected
      const gone = sel?.type === 'wall' && !j.walls.some((w) => w.id === sel.id)
      return { walls: j.walls, openings: j.openings, ...(gone ? { selected: null } : {}) }
    }),
  updateWall: (id, patch, key) => {
    get().pushHistory(key ?? `wall:${id}`)
    set((s) => ({
      walls: s.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      // keep openings inside the (possibly shortened) wall
      // a virtual divider holds no doors/windows
      openings: (patch.virtual ? s.openings.filter((o) => o.wallId !== id) : s.openings).map((o) => {
        if (o.wallId !== id) return o
        const w = s.walls.find((x) => x.id === id)
        if (!w) return o
        const merged = { ...w, ...patch }
        const len = wallLength(merged)
        return { ...o, offsetCm: Math.max(0, Math.min(len, o.offsetCm)) }
      }),
    }))
  },
  moveWallEnds: (moves, key) => {
    if (!moves.length) return
    get().pushHistory(key)
    set((s) => {
      const walls = s.walls.map((w) => {
        let n = w
        for (const m of moves) {
          if (m.id !== w.id) continue
          n = m.end === 1 ? { ...n, x1: m.x, y1: m.y } : { ...n, x2: m.x, y2: m.y }
        }
        return n
      })
      const byId = new Map(walls.map((w) => [w.id, w]))
      const before = new Map(s.walls.map((w) => [w.id, w]))
      const openings = s.openings.map((o) => {
        const nw = byId.get(o.wallId)
        const ow = before.get(o.wallId)
        if (!nw || !ow || nw === ow) return o
        // keep the opening where it was in the room, measured along the moved wall
        const od = wallDir(ow)
        const cx = ow.x1 + od.x * o.offsetCm
        const cy = ow.y1 + od.y * o.offsetCm
        const nd = wallDir(nw)
        const len = wallLength(nw)
        const off = (cx - nw.x1) * nd.x + (cy - nw.y1) * nd.y
        const half = Math.min(o.widthCm / 2, len / 2)
        return { ...o, offsetCm: Math.max(half, Math.min(len - half, off)) }
      })
      return { walls, openings }
    })
  },
  removeWall: (id) => {
    get().pushHistory()
    set((s) => ({
      walls: s.walls.filter((w) => w.id !== id),
      openings: s.openings.filter((o) => o.wallId !== id),
      selected: s.selected?.id === id ? null : s.selected,
    }))
  },
  applyDetectedWalls: (detected, replace) => {
    get().pushHistory()
    const newWalls: Wall[] = []
    const newOpenings: Opening[] = []
    for (const d of detected) {
      const wall: Wall = { id: uid('wall'), x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, thicknessCm: d.thicknessCm }
      newWalls.push(wall)
      for (const o of d.openings) newOpenings.push({ id: uid('open'), wallId: wall.id, ...o })
    }
    const joined = joinStraightWalls(
      replace ? newWalls : [...get().walls, ...newWalls],
      replace ? newOpenings : [...get().openings, ...newOpenings],
    )
    set((s) => ({
      walls: joined.walls,
      openings: joined.openings,
      roomStyles: replace ? [] : s.roomStyles,
      // furniture the app placed itself belongs to the OLD walls/room names (a bathtub in what is now the kitchen):
      // drop it; the user's own items stay
      placedItems: replace ? s.placedItems.filter((i) => !i.auto && !i.fixture) : s.placedItems,
      selected: null, selectedItemIds: [],
    }))
  },
  addOpening: (o) => {
    get().pushHistory()
    const id = uid('open')
    set((s) => ({ openings: [...s.openings, { ...o, id }] }))
    return id
  },
  updateOpening: (id, patch, key) => {
    get().pushHistory(key ?? `open:${id}`)
    set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }))
  },
  removeOpening: (id) => {
    get().pushHistory()
    set((s) => ({
      openings: s.openings.filter((o) => o.id !== id),
      selected: s.selected?.id === id ? null : s.selected,
    }))
  },

  addItemFromProduct: (p, xCm, zCm) => {
    get().pushHistory()
    const id = uid('item')
    const item: PlacedItem = {
      id,
      productId: p.id,
      xCm,
      zCm,
      rotationDeg: 0,
      title: p.title,
      storeName: p.store_name,
      productUrl: p.product_url,
      priceIls: p.price_ils,
      category: p.category,
      widthCm: p.width_cm,
      depthCm: p.depth_cm,
      heightCm: p.height_cm,
      imageUrl: p.image_url,
    }
    // a dishwasher dropped near the free space under the worktop goes straight into it
    const fit = fitIntoKitchenGap(item, get().placedItems)
    if (fit) Object.assign(item, fit)
    set((s) => ({ placedItems: [...s.placedItems, item], selected: { type: 'item', id }, tool: 'select' }))
    return id
  },
  moveItemLive: (id, xCm, zCm) =>
    set((s) => {
      // dragging one item of a Ctrl-selected group moves the whole group by the same amount
      const src = s.placedItems.find((i) => i.id === id)
      const group = src && s.selectedItemIds.includes(id) ? new Set(s.selectedItemIds) : null
      const dx = src ? xCm - src.xCm : 0
      const dz = src ? zCm - src.zCm : 0
      const r1 = (v: number) => Math.round(v * 10) / 10
      // dragged near the free space under the worktop, an appliance that fits clicks into it
      const fit = src && !group ? fitIntoKitchenGap({ ...src, xCm, zCm }, s.placedItems) : null
      return {
        placedItems: s.placedItems.map((i) =>
          i.id === id
            ? { ...i, ...(fit ?? { xCm, zCm }) }
            : group?.has(i.id)
              ? { ...i, xCm: r1(i.xCm + dx), zCm: r1(i.zCm + dz) }
              : i,
        ),
      }
    }),
  nudgeSelected: (dxCm, dzCm) => {
    const s = get()
    const ids = new Set(s.selectedItemIds.length ? s.selectedItemIds : s.selected?.type === 'item' ? [s.selected.id] : [])
    if (!ids.size) return
    get().pushHistory('nudge')
    const r1 = (v: number) => Math.round(v * 10) / 10
    set((st) => ({
      placedItems: st.placedItems.map((i) => (ids.has(i.id) ? { ...i, xCm: r1(i.xCm + dxCm), zCm: r1(i.zCm + dzCm) } : i)),
    }))
  },
  setItemRotationLive: (id, deg) =>
    set((s) => ({
      placedItems: s.placedItems.map((i) => (i.id === id ? { ...i, rotationDeg: ((deg % 360) + 360) % 360 } : i)),
    })),
  setKitchenFinish: (finish, tint) => {
    get().pushHistory()
    set((s) => ({
      placedItems: s.placedItems.map((i) =>
        isKitchenModule(i.fixture) ? { ...i, finish: { ...i.finish, ...finish }, ...(tint ? { tint } : {}) } : i,
      ),
    }))
  },
  addFixture: (kind, xCm, zCm, elevationCm = 0) => {
    get().pushHistory()
    const item = fixtureItem(kind, xCm, zCm, elevationCm)
    set((s) => ({ placedItems: [...s.placedItems, item], selected: { type: 'item', id: item.id } }))
    return item.id
  },
  updateItem: (id, patch, key) => {
    get().pushHistory(key ?? `item:${id}`)
    set((s) => ({
      placedItems: s.placedItems.map((i) =>
        i.id === id
          ? {
              ...i,
              ...patch,
              ...(patch.rotationDeg !== undefined ? { rotationDeg: ((patch.rotationDeg % 360) + 360) % 360 } : {}),
            }
          : i,
      ),
    }))
  },
  setProductsPurchased: (productIds, purchased) => {
    get().pushHistory()
    const ids = new Set(productIds)
    set((s) => ({
      placedItems: s.placedItems.map((i) => (ids.has(i.productId) && !i.fixture ? { ...i, purchased: purchased || undefined } : i)),
    }))
  },
  rotateItem90: (id) => {
    get().pushHistory()
    set((s) => {
      const group = s.selectedItemIds.includes(id) ? new Set(s.selectedItemIds) : new Set([id])
      const members = s.placedItems.filter((i) => group.has(i.id))
      // a group turns as one piece around its centre (90° clockwise on the plan)
      const cx = members.reduce((a, i) => a + i.xCm, 0) / (members.length || 1)
      const cz = members.reduce((a, i) => a + i.zCm, 0) / (members.length || 1)
      const r1 = (v: number) => Math.round(v * 10) / 10
      return {
        placedItems: s.placedItems.map((i) =>
          group.has(i.id)
            ? { ...i, xCm: r1(cx - (i.zCm - cz)), zCm: r1(cz + (i.xCm - cx)), rotationDeg: (i.rotationDeg + 90) % 360 }
            : i,
        ),
      }
    })
  },
  duplicateItem: (id) => {
    const st = get()
    const ids = st.selectedItemIds.includes(id) ? st.selectedItemIds : [id]
    const srcs = st.placedItems.filter((i) => ids.includes(i.id))
    if (!srcs.length) return null
    st.pushHistory()
    const copies: PlacedItem[] = srcs.map((src) => ({ ...src, id: uid('item'), xCm: src.xCm + 30, zCm: src.zCm + 30, purchased: undefined }))
    const nid = copies[srcs.findIndex((i) => i.id === id)]?.id ?? copies[0].id
    set((s) => ({
      placedItems: [...s.placedItems, ...copies],
      selected: { type: 'item', id: nid },
      selectedItemIds: copies.length > 1 ? copies.map((c) => c.id) : [],
    }))
    return nid
  },
  removeItem: (id) => {
    get().pushHistory()
    const kept = keptWorktops(get().placedItems, new Set([id]))
    set((s) => {
      const left = s.selectedItemIds.filter((x) => x !== id)
      return {
        placedItems: [...s.placedItems.filter((i) => i.id !== id), ...kept],
        selected: s.selected?.id === id ? null : s.selected,
        selectedItemIds: left.length > 1 ? left : [],
      }
    })
    if (kept.length) get().toast('השיש נשאר במקומו – אפשר להכניס מתחתיו מוצר אחר. מחיקה נוספת תסיר גם אותו', 'info')
  },
  deleteSelected: () => {
    const sel = get().selected
    const group = get().selectedItemIds
    if (group.length) {
      get().pushHistory()
      const ids = new Set(group)
      const kept = keptWorktops(get().placedItems, ids)
      set((s) => ({ placedItems: [...s.placedItems.filter((i) => !ids.has(i.id)), ...kept], selected: null, selectedItemIds: [] }))
      if (kept.length) get().toast('השיש נשאר במקומו – אפשר להכניס מתחתיו מוצר אחר. מחיקה נוספת תסיר גם אותו', 'info')
      return
    }
    if (!sel) return
    if (sel.type === 'item') get().removeItem(sel.id)
    else if (sel.type === 'wall') get().removeWall(sel.id)
    else get().removeOpening(sel.id)
  },

  loadScene: (scene) =>
    set({ ...scene, selected: null, selectedItemIds: [], past: [], future: [], lastHistoryKey: null }),
  resetProject: () =>
    set({
      projectId: null,
      projectName: 'פרויקט חדש',
      floorplanUrl: null,
      floorplanSize: null,
      pixelsPerCm: null,
      scaleEstimated: false,
      ...emptyScene(),
      selected: null, selectedItemIds: [],
      tool: 'select',
      past: [],
      future: [],
      lastHistoryKey: null,
      modelStates: get().modelStates,
    }),
  loadProject: (p) => {
    // walls saved in pieces along one straight line open as one wall
    const { walls, openings } = joinStraightWalls(p.scene.walls ?? [], p.scene.openings ?? [])
    set({
      projectId: p.id,
      projectName: p.name,
      floorplanUrl: p.floorplan_image_url,
      floorplanSize: null,
      pixelsPerCm: p.pixels_per_cm,
      scaleEstimated: false,
      ceilingHeightCm: p.scene.ceilingHeightCm ?? DEFAULT_CEILING_CM,
      northDeg: p.scene.northDeg ?? 0,
      walls,
      openings,
      placedItems: p.scene.placedItems ?? [],
      roomStyles: p.scene.roomStyles ?? [],
      selected: null, selectedItemIds: [],
      tool: 'select',
      past: [],
      future: [],
      lastHistoryKey: null,
    })
  },

  setProducts: (products) => set({ products }),
  setProductsLoading: (v) => set({ productsLoading: v }),
  setCatalogFilters: (f) => set((s) => ({ catalogFilters: { ...s.catalogFilters, ...f } })),
  upsertProductLocal: (p) =>
    set((s) => ({
      products: s.products.some((x) => x.id === p.id)
        ? s.products.map((x) => (x.id === p.id ? p : x))
        : [p, ...s.products],
    })),
  setModelState: (productId, st) => set((s) => ({ modelStates: { ...s.modelStates, [productId]: st } })),

  toast: (message, kind = 'info') => {
    const id = uid('toast')
    set((s) => ({ toasts: [...s.toasts, { id, message, kind }] }))
    setTimeout(() => get().dismissToast(id), kind === 'error' ? 6000 : 3500)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const selectScene = (s: AppState): SceneState => sceneOf(s)
export const selectBudgetTotal = (s: AppState): number =>
  s.placedItems.reduce((sum, i) => sum + (i.fixture ? 0 : i.priceIls), 0)
