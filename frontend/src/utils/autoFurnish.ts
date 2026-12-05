// Auto-furnishing: picks suitable catalog products per room type and places them like a person would —
// beds with the headboard on a wall, wardrobes in corners, the sofa facing the TV, a dining table with chairs
// in the roomiest spot — never blocking doors and never overlapping. All coordinates are plan centimeters.
import type { Category, FixtureKind, Opening, PlacedItem, Point, Product, RoomKind, Wall } from '../types'
import { degToRad, itemCorners, wallCorners, wallDir, wallLength } from './geometry'
import { uid } from './format'
import { roomAt } from './rooms'
import type { RoomLayout } from './rooms'

export interface FurnishRoom {
  id: number
  kind: RoomKind
  areaM2: number
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Preview-only built-in fixture (toilet, bathtub, ...): not a catalog product, no price. */
export interface FixtureSpec {
  kind: FixtureKind
  title: string
  w: number
  d: number
  h: number
}

export const FIXTURES: Record<FixtureKind, FixtureSpec> = {
  toilet: { kind: 'toilet', title: 'אסלה', w: 40, d: 70, h: 80 },
  sink: { kind: 'sink', title: 'כיור עם ארון', w: 60, d: 46, h: 90 },
  bathtub: { kind: 'bathtub', title: 'אמבטיה', w: 170, d: 75, h: 55 },
  shower: { kind: 'shower', title: 'מקלחון', w: 90, d: 90, h: 200 },
  washer: { kind: 'washer', title: 'מכונת כביסה', w: 60, d: 60, h: 85 },
  counter: { kind: 'counter', title: 'משטח עבודה עם ארונות', w: 240, d: 60, h: 90 },
  towel: { kind: 'towel', title: 'מגבת', w: 28, d: 3, h: 70 },
  bath_mat: { kind: 'bath_mat', title: 'שטיחון אמבטיה', w: 60, d: 40, h: 2 },
  laundry_basket: { kind: 'laundry_basket', title: 'סל כביסה', w: 36, d: 36, h: 55 },
  plant: { kind: 'plant', title: 'עציץ', w: 28, d: 28, h: 60 },
  toilet_roll: { kind: 'toilet_roll', title: 'מחזיק נייר טואלט', w: 14, d: 12, h: 14 },
  kitchen_base: { kind: 'kitchen_base', title: 'ארון תחתון', w: 45, d: 60, h: 90 },
  kitchen_drawers: { kind: 'kitchen_drawers', title: 'מגירות (3) עם כיריים', w: 80, d: 60, h: 90 },
  kitchen_tower: { kind: 'kitchen_tower', title: 'עמוד תנור', w: 60, d: 60, h: 220 },
  kitchen_sink: { kind: 'kitchen_sink', title: 'ארון כיור', w: 90, d: 60, h: 90 },
  kitchen_dishwasher: { kind: 'kitchen_dishwasher', title: 'מדיח כלים', w: 60, d: 60, h: 90 },
  kitchen_upper: { kind: 'kitchen_upper', title: 'ארון עליון', w: 80, d: 35, h: 55 },
  wall_shelf: { kind: 'wall_shelf', title: 'מדף צף', w: 45, d: 15, h: 14 },
  kitchen_splash: { kind: 'kitchen_splash', title: 'חיפוי קרמיקה', w: 80, d: 2, h: 60 },
  kitchen_gap: { kind: 'kitchen_gap', title: 'שיש מעל חלל פנוי', w: 60, d: 60, h: 90 },
  kitchen_oven: { kind: 'kitchen_oven', title: 'ארון לתנור בילט-אין', w: 60, d: 60, h: 90 },
  dryer: { kind: 'dryer', title: 'מייבש כביסה', w: 60, d: 60, h: 85 },
  boiler: { kind: 'boiler', title: 'דוד שמש / חשמל', w: 50, d: 50, h: 130 },
  ac_condenser: { kind: 'ac_condenser', title: 'יחידת מיזוג חיצונית', w: 90, d: 35, h: 70 },
  ac_split: { kind: 'ac_split', title: 'מזגן מיני-ספליט', w: 90, d: 20, h: 30 },
  ac_grille: { kind: 'ac_grille', title: 'לובר מיזוג', w: 60, d: 6, h: 25 },
  soffit: { kind: 'soffit', title: 'סופיט גבס עם לובר', w: 220, d: 45, h: 30 },
  mamad_filter: { kind: 'mamad_filter', title: 'יחידת סינון ממ״ד', w: 60, d: 25, h: 40 },
  pendant: { kind: 'pendant', title: 'מנורת תלייה', w: 35, d: 35, h: 45 },
  ceiling_lamp: { kind: 'ceiling_lamp', title: 'גוף תאורה צמוד תקרה', w: 40, d: 40, h: 12 },
  downlight: { kind: 'downlight', title: 'ספוט שקוע', w: 9, d: 9, h: 3 },
  intercom: { kind: 'intercom', title: 'אינטרקום', w: 14, d: 3, h: 22 },
  wall_band: { kind: 'wall_band', title: 'צבע קיר דו-גווני', w: 300, d: 1, h: 115 },
  balcony_curb: { kind: 'balcony_curb', title: 'מדרגת שיש במרפסת', w: 300, d: 20, h: 18 },
  balcony_floor: { kind: 'balcony_floor', title: 'ריצוף מרפסת דרומית', w: 300, d: 200, h: 3 },
  vanity: { kind: 'vanity', title: 'ארון אמבטיה תלוי עם מראה', w: 80, d: 46, h: 85 },
  louvre_screen: { kind: 'louvre_screen', title: 'מסתור כביסה (רפפות)', w: 190, d: 8, h: 250 },
  glass_railing: { kind: 'glass_railing', title: 'מעקה זכוכית', w: 300, d: 8, h: 110 },
  stone_cladding: { kind: 'stone_cladding', title: 'חיפוי אבן', w: 300, d: 3, h: 270 },
  socket: { kind: 'socket', title: 'שקע חשמל', w: 8, d: 1.5, h: 8 },
  switch: { kind: 'switch', title: 'מתג תאורה', w: 8, d: 1.5, h: 8 },
  data_point: { kind: 'data_point', title: 'נקודת טלוויזיה / תקשורת', w: 8, d: 1.5, h: 8 },
}

/**
 * Fixed fittings that belong to one particular apartment (its AC soffit and grilles, MAMAD filter, intercom, utility-shaft
 * units, two-tone wall, balcony curb and deck). They are only placed when the household profile asks for them.
 */
const FITTING_KINDS = new Set<FixtureKind>([
  'boiler', 'ac_condenser', 'ac_split', 'ac_grille', 'soffit', 'mamad_filter', 'intercom', 'wall_band', 'balcony_curb', 'balcony_floor',
])

export interface Placement {
  product?: Product
  fixture?: FixtureSpec
  xCm: number
  zCm: number
  rotationDeg: number
  /** underside height above the floor (wall-mounted or standing on a worktop) */
  elevationCm?: number
  tint?: string
  /** lies on the floor under other furniture (rug): drawn first, never blocks anything */
  flat?: boolean
  /** small things dressing a bathroom / kitchen: kept when only the fixtures are rebuilt */
  dressing?: boolean
}

type Catalog = Partial<Record<Category, Product[]>>

/** Things the owner already bought: placed by default in their room instead of a catalog suggestion. */
export interface OwnedFurniture {
  masterBed?: Product
  /** outdoor seating set (sofa, armchairs, coffee table as one footprint) for the balcony */
  balconySet?: Product
  masterWardrobe?: Product
  /** gateleg dining table (opened) and its folding chairs */
  diningTable?: Product
  diningChair?: Product
  waterBar?: Product
  hookRack?: Product
  trashCan?: Product
  oven?: Product
  hob?: Product
  fridge?: Product
  heater?: Product
  /** living room: L-shaped sofa, rug under it, coffee table on the rug, wall-mounted TV */
  sofa?: Product
  rug?: Product
  coffeeTable?: Product
  tv?: Product
  /** living-room extras: soundbar on the media unit, repaintable glass cabinet with the PS5 on top, dried-flower decor */
  soundbar?: Product
  cabinet?: Product
  ps5?: Product
  pampas?: Product
  statice?: Product
  beerBottle?: Product
  dahlia?: Product
  macrame?: Product
  pomi?: Product
  /** home entrance: slim shoe cabinet by the front door with the sunburst mirror hung above it */
  shoeCabinet?: Product
  mirror?: Product
  /** parlor palm in its white pot, floor standing */
  palm?: Product
}

interface PlacedEntry {
  poly: Point[]
  product?: Product
  fixture?: FixtureSpec
  xCm: number
  zCm: number
  rotationDeg: number
  /** hangs on a wall / stands on a worktop: only blocks things at its own height */
  mounted?: boolean
  /** lies on the floor (rug): never blocks anything */
  flat?: boolean
  elevationCm?: number
  /** height of the item's top above the floor */
  top: number
  tint?: string
  dressing?: boolean
}

interface WallZone {
  poly: Point[]
  bottom: number
  top: number
}

const STEP = 10
const GAP = 3 // cm of breathing room added around every footprint when testing
const rotations = [0, 90, 180, 270]

// ------------------------------------------------------------------ geometry helpers

function overlaps(a: Point[], b: Point[]): boolean {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const nx = -(q.y - p.y)
      const ny = q.x - p.x
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity
      for (const v of a) {
        const d = v.x * nx + v.y * ny
        aMin = Math.min(aMin, d)
        aMax = Math.max(aMax, d)
      }
      for (const v of b) {
        const d = v.x * nx + v.y * ny
        bMin = Math.min(bMin, d)
        bMax = Math.max(bMax, d)
      }
      if (aMax <= bMin || bMax <= aMin) return false
    }
  return true
}

const frontOf = (rotDeg: number): Point => {
  const a = degToRad(rotDeg)
  return { x: -Math.sin(a), y: Math.cos(a) } // local +z in plan space
}

class Room {
  placed: PlacedEntry[] = []
  doorZones: Point[][] = []
  /** walking space kept free in front of fixtures (nothing else may be put there) */
  reserved: Point[][] = []
  /** place the apartment-specific fittings (see FITTING_KINDS) */
  fittings = true
  /** where doors / windows are in the walls, with their heights (wall-mounted things must not cover them) */
  openingZones: WallZone[] = []
  constructor(
    private layout: RoomLayout,
    readonly info: FurnishRoom,
    /** exact 3D wall shapes (including the half-thickness each end sticks out) */
    private wallPolys: Point[][] = [],
  ) {}

  inside(x: number, y: number): boolean {
    return roomAt(this.layout, x, y) === this.info.id
  }

  footprint(x: number, z: number, rot: number, w: number, d: number): Point[] {
    return itemCorners({ xCm: x, zCm: z, rotationDeg: rot, widthCm: w + GAP * 2, depthCm: d + GAP * 2 })
  }

  /** Is the whole (slightly inflated) footprint inside the room, off the door zones and clear of placed items? */
  fits(x: number, z: number, rot: number, w: number, d: number, ignore?: Point[]): boolean {
    const poly = this.footprint(x, z, rot, w, d)
    // dense sampling (every ~12 cm) so a thin wall can never slip between sample points
    if (!this.samples(x, z, rot, w + GAP * 2, d + GAP * 2).every((p) => this.inside(p.x, p.y))) return false
    // exact wall shapes: nothing may overlap a wall, even where the room raster is coarse
    const exact = itemCorners({ xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d })
    if (this.wallPolys.some((wp) => overlaps(exact, wp))) return false
    if (this.doorZones.some((z2) => overlaps(poly, z2))) return false
    if (this.reserved.some((z2) => overlaps(poly, z2))) return false
    return !this.placed.some((p) => !p.mounted && !p.flat && p.poly !== ignore && overlaps(poly, p.poly))
  }

  /** Slide an item straight back until its back edge is about 1 cm from the wall behind it. */
  snapBack(x: number, z: number, rot: number, w: number, d: number): { x: number; z: number } {
    const f = frontOf(rot)
    const hits = (t: number) =>
      this.wallPolys.some((wp) => overlaps(itemCorners({ xCm: x - f.x * t, zCm: z - f.y * t, rotationDeg: rot, widthCm: w, depthCm: d }), wp))
    if (hits(0)) return { x, z }
    for (let t = 0.5; t <= 60; t += 0.5) {
      if (hits(t)) { const back = Math.max(0, t - 1.5); return { x: x - f.x * back, z: z - f.y * back } } // ~1 cm left so rounding to whole cm can never push it into the wall
    }
    return { x, z }
  }

  /** Does the item's exact footprint overlap a drawn wall? */
  hitsWall(x: number, z: number, rot: number, w: number, d: number): boolean {
    const exact = itemCorners({ xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d })
    return this.wallPolys.some((wp) => overlaps(exact, wp))
  }

  /** Is there a real drawn wall right behind the item's back edge (not just the edge of the detected room)? */
  wallBehind(x: number, z: number, rot: number, w: number, d: number): boolean {
    const f = frontOf(rot)
    const back = itemCorners({ xCm: x - f.x * 3.5, zCm: z - f.y * 3.5, rotationDeg: rot, widthCm: w, depthCm: d })
    return this.wallPolys.some((wp) => overlaps(back, wp))
  }

  /**
   * Can a wall-mounted (or worktop-standing) item occupying heights [bottom, top] sit here? It must stay clear of
   * wall shapes, doors / windows at that height, other mounted items at that height and any floor item taller than
   * `bottom` (a mirror above the sink, a TV above the media unit are fine only when there is height to spare).
   */
  fitsMounted(x: number, z: number, rot: number, w: number, d: number, bottom: number, top: number, needRoom = true): boolean {
    const poly = this.footprint(x, z, rot, w, d)
    if (needRoom && !this.samples(x, z, rot, w + GAP * 2, d + GAP * 2).every((p) => this.inside(p.x, p.y))) return false
    const exact = itemCorners({ xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d })
    if (this.wallPolys.some((wp) => overlaps(exact, wp))) return false
    if (this.openingZones.some((o) => o.bottom < top && o.top > bottom && overlaps(poly, o.poly))) return false
    return !this.placed.some((p) => {
      if (p.flat || !overlaps(poly, p.poly)) return false
      if (p.mounted) return (p.elevationCm ?? 0) < top && (p.elevationCm ?? 0) + p.top > bottom
      return p.top > bottom
    })
  }

  /** Best wall-flush spot for an item hanging at [bottom, top]; the pose it returns is already snapped to the wall. */
  mountBest(w: number, d: number, bottom: number, top: number, score: (c: { x: number; z: number; rot: number }) => number): { x: number; z: number; rot: number } | null {
    let best = -Infinity
    let pose: { x: number; z: number; rot: number } | null = null
    const { minX, minY, maxX, maxY } = this.info
    for (let x = minX; x <= maxX; x += STEP / 2)
      for (let z = minY; z <= maxY; z += STEP / 2)
        for (const rot of rotations) {
          if (!this.backOnWall(x, z, rot, d) || !this.fitsMounted(x, z, rot, w, d, bottom, top)) continue
          const s = score({ x, z, rot })
          if (s > best) {
            const snapped = this.snapBack(x, z, rot, w, d)
            if (!this.wallBehind(snapped.x, snapped.z, rot, w, d)) continue // the detected room edge is not always a drawn wall
            best = s
            pose = { x: snapped.x, z: snapped.z, rot }
          }
        }
    if (!pose || best === -Infinity) return null
    return pose
  }

  addMounted(what: { product?: Product; fixture?: FixtureSpec }, x: number, z: number, rot: number, elevationCm: number, tint?: string, dressing = true): void {
    const w = what.product?.width_cm ?? what.fixture!.w
    const d = what.product?.depth_cm ?? what.fixture!.d
    const h = what.product?.height_cm ?? what.fixture!.h
    this.placed.push({ poly: this.footprint(x, z, rot, w, d), ...what, xCm: x, zCm: z, rotationDeg: rot, mounted: true, elevationCm, top: h, tint, dressing })
  }

  /** A flat item (rug, bath mat): entirely inside the room and clear of walls; other furniture may stand on it. */
  fitsFlat(x: number, z: number, rot: number, w: number, d: number, avoidFloor = false): boolean {
    if (!this.samples(x, z, rot, w, d).every((p) => this.inside(p.x, p.y))) return false
    const exact = itemCorners({ xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d })
    if (this.wallPolys.some((wp) => overlaps(exact, wp))) return false
    return !avoidFloor || !this.placed.some((p) => !p.mounted && !p.flat && overlaps(exact, p.poly))
  }

  addFlat(what: { product?: Product; fixture?: FixtureSpec }, x: number, z: number, rot: number, tint?: string, dressing = false): void {
    const w = what.product?.width_cm ?? what.fixture!.w
    const d = what.product?.depth_cm ?? what.fixture!.d
    const h = what.product?.height_cm ?? what.fixture!.h
    this.placed.push({ poly: this.footprint(x, z, rot, w, d), ...what, xCm: x, zCm: z, rotationDeg: rot, flat: true, top: h, tint, dressing })
  }

  private samples(x: number, z: number, rot: number, w: number, d: number): Point[] {
    const a = degToRad(rot)
    const c = Math.cos(a)
    const s = Math.sin(a)
    const nu = Math.max(2, Math.ceil(w / 12) + 1)
    const nv = Math.max(2, Math.ceil(d / 12) + 1)
    const out: Point[] = []
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const u = -w / 2 + (w * i) / (nu - 1)
        const v = -d / 2 + (d * j) / (nv - 1)
        out.push({ x: x + u * c - v * s, y: z + u * s + v * c })
      }
    return out
  }

  /** Free distance from (x, y) along dir while staying inside the room (capped). */
  free(x: number, y: number, dir: Point, max = 500): number {
    let t = 0
    while (t < max && this.inside(x + dir.x * (t + STEP), y + dir.y * (t + STEP))) t += STEP
    return t
  }

  /** A plan point guaranteed to lie inside this room. */
  repPoint(): Point {
    return this.layout.rooms[this.info.id].rep
  }

  /** Windows (openings that start above the floor) in this room's walls: centre, sill and top heights. */
  windows(): { x: number; z: number; bottom: number; top: number }[] {
    const out: { x: number; z: number; bottom: number; top: number }[] = []
    for (const o of this.openingZones) {
      if (o.bottom <= 20) continue
      const c = centre(o.poly)
      const near = [[35, 0], [-35, 0], [0, 35], [0, -35]].some(([dx, dz]) => this.inside(c.x + dx, c.y + dz))
      if (near) out.push({ x: c.x, z: c.y, bottom: o.bottom, top: o.top })
    }
    return out
  }

  /** True when the back (-z) edge of the item sits against a wall. */
  backOnWall(x: number, z: number, rot: number, d: number): boolean {
    const f = frontOf(rot)
    const reach = d / 2 + GAP + STEP + 2 // window wider than the scan step: no wall-flush spot is missed between samples
    const bx = x - f.x * reach
    const by = z - f.y * reach
    return !this.inside(bx, by)
  }

  add(product: Product, x: number, z: number, rot: number, dressing = false): void {
    this.placed.push({
      poly: this.footprint(x, z, rot, product.width_cm, product.depth_cm),
      product,
      xCm: x,
      zCm: z,
      rotationDeg: rot,
      top: product.height_cm,
      dressing,
    })
  }

  addFixture(spec: FixtureSpec, x: number, z: number, rot: number, tint?: string): void {
    // the mirror over a sink reaches well above the cabinet: count it, so nothing is hung in front of it
    const top = spec.kind === 'sink' ? 165 : spec.h
    this.placed.push({ poly: this.footprint(x, z, rot, spec.w, spec.d), fixture: spec, xCm: x, zCm: z, rotationDeg: rot, top, tint })
  }

  candidates(w: number, d: number, rotSet = rotations): { x: number; z: number; rot: number }[] {
    const out: { x: number; z: number; rot: number }[] = []
    const { minX, minY, maxX, maxY } = this.info
    for (let x = minX; x <= maxX; x += STEP)
      for (let z = minY; z <= maxY; z += STEP)
        for (const rot of rotSet) if (this.fits(x, z, rot, w, d)) out.push({ x, z, rot })
    return out
  }
}

// ------------------------------------------------------------------ product choice

function pick(
  catalog: Catalog,
  cat: Category,
  ok: (p: Product) => boolean,
  target: (p: Product) => number,
  variant = 0,
): Product | null {
  const list = (catalog[cat] ?? []).filter(ok).sort((a, b) => target(a) - target(b))
  if (!list.length) return null
  const top = list.slice(0, Math.min(6, list.length))
  return top[variant % top.length]
}

const near = (v: number, goal: number) => Math.abs(v - goal)

// ------------------------------------------------------------------ per-room furnishing

function furnishBedroom(r: Room, catalog: Catalog, variant: number, ownedBed?: Product, ownedWardrobe?: Product): void {
  const master = r.info.kind === 'master'
  const bedW = master ? 180 : r.info.areaM2 >= 11 ? 160 : 140
  const suggested = pick(
    catalog,
    'bed',
    (p) => p.width_cm >= bedW - 25 && p.width_cm <= bedW + 25 && p.depth_cm <= 222 && p.depth_cm >= 185 && p.height_cm <= 140,
    (p) => near(p.width_cm, bedW) + near(p.depth_cm, 205) / 2,
    variant,
  )
  const doors = r.doorZones.map((z) => ({ x: z.reduce((s, p) => s + p.x, 0) / z.length, y: z.reduce((s, p) => s + p.y, 0) / z.length }))
  const placeBed = (b: Product): { x: number; z: number; rot: number } | null => {
    let pose: { x: number; z: number; rot: number } | null = null
    let best = -Infinity
    for (const c of r.candidates(b.width_cm, b.depth_cm)) {
      if (!r.backOnWall(c.x, c.z, c.rot, b.depth_cm)) continue
      const right = frontOf(c.rot)
      const lat = { x: -right.y, y: right.x }
      const L = r.free(c.x, c.z, lat, 150)
      const R = r.free(c.x, c.z, { x: -lat.x, y: -lat.y }, 150)
      const clearance = r.free(c.x, c.z, right, 400) - b.depth_cm / 2
      const doorDist = doors.length ? Math.min(...doors.map((d) => Math.hypot(d.x - c.x, d.y - c.z))) : 300
      const score = Math.min(doorDist, 400) * 0.5 + Math.min(L - b.width_cm / 2, R - b.width_cm / 2, 60) * 3 - Math.abs(L - R) * 0.6 + Math.min(clearance, 200) * 0.4
      if (score > best) {
        best = score
        pose = c
      }
    }
    if (pose) r.add(b, pose.x, pose.z, pose.rot)
    return pose
  }
  // the bed the owner already bought wins in the main bedroom; if it cannot fit there, fall back to a catalog suggestion
  let bed: Product | null = null
  let bedPose: { x: number; z: number; rot: number } | null = null
  for (const candidate of [master ? ownedBed : undefined, suggested]) {
    if (!candidate || bedPose) continue
    bedPose = placeBed(candidate)
    if (bedPose) bed = candidate
  }

  // bedside tables on either side of the bed
  if (bed && bedPose) {
    const table = pick(catalog, 'storage', (p) => p.width_cm >= 35 && p.width_cm <= 60 && p.depth_cm <= 50 && p.height_cm >= 35 && p.height_cm <= 65, (p) => near(p.width_cm, 45), variant)
    if (table) {
      const f = frontOf(bedPose.rot)
      const lat = { x: -f.y, y: f.x }
      for (const side of [1, -1]) {
        const off = bed.width_cm / 2 + table.width_cm / 2 + GAP * 2 + 2
        const back = bed.depth_cm / 2 - table.depth_cm / 2
        const x = bedPose.x + lat.x * off * side - f.x * back
        const z = bedPose.z + lat.y * off * side - f.y * back
        if (r.fits(x, z, bedPose.rot, table.width_cm, table.depth_cm)) r.add(table, x, z, bedPose.rot)
      }
    }
  }

  // wardrobe: corner or wall, door zone and bed respected
  const suggestedWardrobe = pick(
    catalog,
    'wardrobe',
    (p) => p.width_cm >= 100 && p.width_cm <= 260 && p.depth_cm <= 68 && p.height_cm >= 190,
    (p) => near(p.width_cm, master ? 220 : 160) + near(p.depth_cm, 60),
    variant,
  )
  // the wardrobe the owner already ordered wins in the main bedroom; a catalog one is the fallback
  for (const wardrobe of [master ? ownedWardrobe : undefined, suggestedWardrobe]) {
    if (!wardrobe) continue
    let best = -Infinity
    let pose: { x: number; z: number; rot: number } | null = null
    for (const c of r.candidates(wardrobe.width_cm, wardrobe.depth_cm)) {
      if (!r.backOnWall(c.x, c.z, c.rot, wardrobe.depth_cm)) continue
      const f = frontOf(c.rot)
      const lat = { x: -f.y, y: f.x }
      const L = r.free(c.x, c.z, lat, 150) - wardrobe.width_cm / 2
      const R = r.free(c.x, c.z, { x: -lat.x, y: -lat.y }, 150) - wardrobe.width_cm / 2
      const front = r.free(c.x, c.z, f, 300) - wardrobe.depth_cm / 2
      if (front < 85) continue
      const score = -Math.min(L, R) * 2 + Math.min(front, 200) * 0.3
      if (score > best) {
        best = score
        pose = c
      }
    }
    if (pose) {
      const flush = r.snapBack(pose.x, pose.z, pose.rot, wardrobe.width_cm, wardrobe.depth_cm)
      r.add(wardrobe, flush.x, flush.z, pose.rot)
      break
    }
  }

  // desk for rooms with space to spare (kids / home office feel)
  if (r.info.areaM2 >= 9 && !master) {
    const desk = pick(catalog, 'desk', (p) => p.width_cm >= 100 && p.width_cm <= 150 && p.depth_cm <= 75, (p) => near(p.width_cm, 120), variant)
    if (desk) {
      const c = r.candidates(desk.width_cm, desk.depth_cm).filter((q) => r.backOnWall(q.x, q.z, q.rot, desk.depth_cm))
      const pose = c.sort((a, b) => r.free(b.x, b.z, frontOf(b.rot), 300) - r.free(a.x, a.z, frontOf(a.rot), 300))[0]
      if (pose) r.add(desk, pose.x, pose.z, pose.rot)
    }
  }
}

function furnishLiving(r: Room, catalog: Catalog, variant: number, owned: OwnedFurniture = {}): void {
  const tv = pick(catalog, 'tv_unit', (p) => p.width_cm >= 130 && p.width_cm <= 220 && p.depth_cm <= 50 && p.height_cm <= 70, (p) => near(p.width_cm, 180), variant)
  let tvPose: { x: number; z: number; rot: number } | null = null
  if (tv) {
    let best = -Infinity
    for (const c of r.candidates(tv.width_cm, tv.depth_cm)) {
      if (!r.backOnWall(c.x, c.z, c.rot, tv.depth_cm)) continue
      const f = frontOf(c.rot)
      const lat = { x: -f.y, y: f.x }
      const depthFree = r.free(c.x, c.z, f, 600)
      const L = r.free(c.x, c.z, lat, 200)
      const R = r.free(c.x, c.z, { x: -lat.x, y: -lat.y }, 200)
      const score = Math.min(depthFree, 450) - Math.abs(L - R) * 0.8
      if (depthFree >= 280 && score > best) {
        best = score
        tvPose = c
      }
    }
    if (tvPose) {
      const flush = r.snapBack(tvPose.x, tvPose.z, tvPose.rot, tv.width_cm, tv.depth_cm) // the media unit stands flush on the wall
      tvPose = { ...flush, rot: tvPose.rot }
      r.add(tv, tvPose.x, tvPose.z, tvPose.rot)
      if (owned.tv) {
        // the 65" TV hangs on the wall above the media unit, centred on it, its bottom edge about 80 cm up
        const tvw = owned.tv
        const elev = Math.max(tv.height_cm + 25, 80)
        const wallPose = r.snapBack(tvPose.x, tvPose.z, tvPose.rot, tvw.width_cm, tvw.depth_cm)
        if (r.fitsMounted(wallPose.x, wallPose.z, tvPose.rot, tvw.width_cm, tvw.depth_cm, elev, elev + tvw.height_cm, false))
          r.addMounted({ product: tvw }, wallPose.x, wallPose.z, tvPose.rot, elev, undefined, false)
      }
    }
  }

  // small things standing on a surface: `base` is the surface's pose, u along its width, v toward its front
  const standOn = (prod: Product | undefined, base: Pose, u: number, v: number, elev: number): void => {
    if (!prod) return
    const pos = localToPlan({ xCm: base.x, zCm: base.z, rotationDeg: base.rot }, u, v)
    r.addMounted({ product: prod }, pos.x, pos.z, base.rot, elev, undefined, false)
  }
  /** v that puts a thing of depth `d` on a surface of depth `sd`: a little toward the front, never off the edge */
  const onTop = (sd: number, d: number, front = 2): number => Math.max((sd - d) / 2 - front, -Math.max(0, (d - sd) / 2) - 2)

  if (tv && tvPose) {
    const unit = tvPose
    standOn(owned.soundbar, unit, 0, onTop(tv.depth_cm, owned.soundbar?.depth_cm ?? 8, 6), tv.height_cm)
    if (tv.width_cm >= 160) {
      // a bouquet at each end of the unit, clear of the soundbar
      if (owned.pampas) standOn(owned.pampas, unit, -(tv.width_cm / 2 - owned.pampas.width_cm / 2 - 4), onTop(tv.depth_cm, owned.pampas.depth_cm), tv.height_cm)
      if (owned.beerBottle) standOn(owned.beerBottle, unit, tv.width_cm / 2 - owned.beerBottle.width_cm / 2 - 4, onTop(tv.depth_cm, owned.beerBottle.depth_cm), tv.height_cm)
    }
  }

  // the repaintable glass cabinet stands against the same wall beside the media unit, the PS5 on top of it
  let cabinetPose: Pose | null = null
  const cab = owned.cabinet
  if (cab) {
    let best = -Infinity
    for (const c of r.candidates(cab.width_cm, cab.depth_cm)) {
      if (!r.backOnWall(c.x, c.z, c.rot, cab.depth_cm)) continue
      let score: number
      if (tv && tvPose) {
        if (c.rot !== tvPose.rot) continue
        const f = frontOf(tvPose.rot)
        const lat = { x: -f.y, y: f.x }
        const dx = c.x - tvPose.x
        const dz = c.z - tvPose.z
        const u = dx * lat.x + dz * lat.y
        const v = dx * f.x + dz * f.y
        score = -(Math.abs(Math.abs(u) - (tv.width_cm / 2 + cab.width_cm / 2 + 12)) + Math.abs(v) * 2)
      } else {
        score = r.free(c.x, c.z, frontOf(c.rot), 400)
      }
      if (score > best) {
        best = score
        cabinetPose = c
      }
    }
    if (cabinetPose) {
      const flush = r.snapBack(cabinetPose.x, cabinetPose.z, cabinetPose.rot, cab.width_cm, cab.depth_cm)
      cabinetPose = { ...flush, rot: cabinetPose.rot }
      r.add(cab, cabinetPose.x, cabinetPose.z, cabinetPose.rot)
      standOn(owned.ps5, cabinetPose, -cab.width_cm * 0.2, onTop(cab.depth_cm, owned.ps5?.depth_cm ?? 11, 6), cab.height_cm)
      standOn(owned.pomi, cabinetPose, cab.width_cm * 0.22, onTop(cab.depth_cm, owned.pomi?.depth_cm ?? 25, 0), cab.height_cm)
    }
  }

  const ownedSofa = owned.sofa
  const sofa = ownedSofa ?? pick(catalog, 'sofa', (p) => p.width_cm >= 190 && p.width_cm <= 260 && p.depth_cm <= 110, (p) => near(p.width_cm, 220), variant)
  let sofaPose: { x: number; z: number; rot: number } | null = null
  let sofaPoly: Point[] | undefined
  if (sofa && tv && tvPose) {
    const f = frontOf(tvPose.rot)
    const rot = (tvPose.rot + 180) % 360
    let bestErr = Infinity
    for (let dist = 230; dist <= (ownedSofa ? 420 : 360); dist += STEP) {
      for (let lateral = 0; lateral <= 60; lateral += STEP) {
        for (const sgn of [1, -1]) {
          const lat = { x: -f.y * sgn, y: f.x * sgn }
          const x = tvPose.x + f.x * dist + lat.x * lateral
          const z = tvPose.z + f.y * dist + lat.y * lateral
          if (!r.fits(x, z, rot, sofa.width_cm, sofa.depth_cm)) continue
          const err = Math.abs(dist - 280) + lateral
          if (err < bestErr) {
            bestErr = err
            sofaPose = { x, z, rot }
          }
        }
      }
    }
    if (sofaPose) {
      r.add(sofa, sofaPose.x, sofaPose.z, sofaPose.rot)
      sofaPoly = r.placed[r.placed.length - 1].poly
    }
  }

  const table = owned.coffeeTable ?? pick(catalog, 'coffee_table', (p) => p.width_cm >= 80 && p.width_cm <= 130 && p.depth_cm <= 75 && p.height_cm <= 55, (p) => near(p.width_cm, 100), variant)
  let tablePose: { x: number; z: number } | null = null
  if (table && tvPose && sofaPose && tv && sofa) {
    const f = frontOf(tvPose.rot)
    if (ownedSofa) {
      // L-shaped sofa: the coffee table sits in front of the two-seater (the chaise takes the other side)
      const sf = frontOf(sofaPose.rot)
      const a = degToRad(sofaPose.rot)
      const sx = { x: Math.cos(a), y: Math.sin(a) } // sofa-local +x (its chaise is on -x)
      const mainDepth = Math.min(sofa.depth_cm * 0.57, 90)
      for (const gap of [38, 32, 46, 28]) {
        const v = -sofa.depth_cm / 2 + mainDepth + gap + table.depth_cm / 2
        const u = sofa.width_cm * 0.22
        const x = sofaPose.x + sx.x * u + sf.x * v
        const z = sofaPose.z + sx.y * u + sf.y * v
        // the L's notch lies inside the sofa's rectangle: only the chaise and the back must stay clear
        if (r.fits(x, z, sofaPose.rot, table.width_cm, table.depth_cm, sofaPoly)) {
          tablePose = { x, z }
          break
        }
      }
    } else {
      const sofaDist = Math.hypot(sofaPose.x - tvPose.x, sofaPose.z - tvPose.z)
      const mid = sofaDist - sofa.depth_cm / 2 - 55 - table.depth_cm / 2
      if (r.fits(tvPose.x + f.x * mid, tvPose.z + f.y * mid, tvPose.rot, table.width_cm, table.depth_cm))
        tablePose = { x: tvPose.x + f.x * mid, z: tvPose.z + f.y * mid }
    }
    if (tablePose) {
      const tableRot = ownedSofa ? sofaPose.rot : tvPose.rot
      r.add(table, tablePose.x, tablePose.z, tableRot)
      standOn(owned.statice, { x: tablePose.x, z: tablePose.z, rot: tableRot }, 0, 0, table.height_cm)
    }
  }

  // the rug lies under the front of the sofa and the coffee table, sofa legs on its edge
  if (owned.rug && sofa && sofaPose) {
    const rug = owned.rug
    const sf = frontOf(sofaPose.rot)
    const a = degToRad(sofaPose.rot)
    const sx = { x: Math.cos(a), y: Math.sin(a) }
    const mainDepth = ownedSofa ? Math.min(sofa.depth_cm * 0.57, 90) : sofa.depth_cm
    const uBase = ownedSofa ? sofa.width_cm * 0.05 : 0
    let placed = false
    for (const back of [0.45, 0.2, 0.7, 0]) {
      for (const du of [0, 20, -20]) {
        const v = -sofa.depth_cm / 2 + mainDepth * back + rug.depth_cm / 2
        const x = sofaPose.x + sx.x * (uBase + du) + sf.x * v
        const z = sofaPose.z + sx.y * (uBase + du) + sf.y * v
        if (r.fitsFlat(x, z, sofaPose.rot, rug.width_cm, rug.depth_cm)) {
          r.addFlat({ product: rug }, x, z, sofaPose.rot)
          placed = true
          break
        }
      }
      if (placed) break
    }
  }

  // dining set in the roomiest remaining spot
  const dining = owned.diningTable ?? pick(catalog, 'dining_table', (p) => p.width_cm >= 150 && p.width_cm <= 230 && p.depth_cm >= 80 && p.depth_cm <= 110 && p.height_cm >= 70 && p.height_cm <= 80, (p) => near(p.width_cm, 180), variant)
  const chair = owned.diningChair ?? pick(catalog, 'chair', (p) => p.width_cm <= 56 && p.depth_cm <= 62 && p.height_cm >= 75 && p.height_cm <= 110, (p) => near(p.width_cm, 45), variant)
  let diningPose: Pose | null = null
  if (dining && chair) {
    let pose: { x: number; z: number; rot: number } | null = null
    // table plus ~55 cm of chair space on the long sides and ~30 cm at the ends; a tighter room gets tucked-in chairs
    for (const [mx, my] of [[60, 110], [44, 84], [30, 60]]) {
      let best = -Infinity
      for (const c of r.candidates(dining.width_cm + mx, dining.depth_cm + my, [0, 90])) {
        if (!r.fits(c.x, c.z, c.rot, dining.width_cm, dining.depth_cm)) continue
        const room = Math.min(
          r.free(c.x, c.z, { x: 1, y: 0 }, 200), r.free(c.x, c.z, { x: -1, y: 0 }, 200),
          r.free(c.x, c.z, { x: 0, y: 1 }, 200), r.free(c.x, c.z, { x: 0, y: -1 }, 200),
        )
        if (room > best) {
          best = room
          pose = c
        }
      }
      if (pose) break
    }
    if (pose) {
      diningPose = pose
      r.add(dining, pose.x, pose.z, pose.rot)
      const tablePoly = r.placed[r.placed.length - 1].poly
      standOn(owned.dahlia, pose, 0, 0, dining.height_cm)
      const f = frontOf(pose.rot)
      const along = { x: -f.y, y: f.x }
      const perChair = chair.width_cm + 8
      const n = Math.max(2, Math.min(4, Math.floor((dining.width_cm - 10) / perChair)))
      for (const side of [1, -1]) {
        for (let i = 0; i < n; i++) {
          const t = ((i + 0.5) / n - 0.5) * (dining.width_cm - perChair * 0.4)
          const off = (dining.depth_cm / 2 + chair.depth_cm / 2 - 14) * side
          const x = pose.x + along.x * t + f.x * off
          const z = pose.z + along.y * t + f.y * off
          const rot = (pose.rot + (side === 1 ? 180 : 0)) % 360 // chairs face the table
          if (r.fits(x, z, rot, chair.width_cm, chair.depth_cm, tablePoly)) r.add(chair, x, z, rot)
        }
      }
    }
  }

  if (owned.macrame) {
    const m = owned.macrame
    const near2 = cabinetPose ?? sofaPose ?? tvPose
    const bottom = 100
    const spot = r.mountBest(m.width_cm, m.depth_cm, bottom, bottom + m.height_cm, (c) => (near2 ? -Math.hypot(c.x - near2.x, c.z - near2.z) : 0))
    if (spot) r.addMounted({ product: m }, spot.x, spot.z, spot.rot, bottom, undefined, false)
  }

  // the parlor palm stands in a free corner-ish spot against a wall, close to the seating
  if (owned.palm) {
    const palm = owned.palm
    const anchorPt = sofaPose ?? tvPose
    let best = -Infinity
    let pose: Pose | null = null
    for (const c of r.candidates(palm.width_cm, palm.depth_cm, [0])) {
      if (!r.backOnWall(c.x, c.z, 0, palm.depth_cm) && !r.backOnWall(c.x, c.z, 90, palm.depth_cm) && !r.backOnWall(c.x, c.z, 180, palm.depth_cm) && !r.backOnWall(c.x, c.z, 270, palm.depth_cm)) continue
      const score = anchorPt ? -Math.hypot(c.x - anchorPt.x, c.z - anchorPt.z) : 0
      if (score > best) {
        best = score
        pose = c
      }
    }
    if (pose) r.add(palm, pose.x, pose.z, 0, false)
  }

  // fixed fittings of the open-plan room: two white bell pendants along the dining / living axis, the AC supply grille
  // high on the TV wall above the TV, and the drywall soffit with its linear vent along the west wall by the dining table
  const pend = FIXTURES.pendant
  const lampAt = [diningPose, tablePose ?? sofaPose].filter((p): p is { x: number; z: number; rot?: number } => !!p)
  for (const p of lampAt) r.addMounted({ fixture: pend }, p.x, p.z, 0, CEILING - pend.h, undefined, false)
  if (tvPose) {
    const g = FIXTURES.ac_grille
    const wallPose = r.snapBack(tvPose.x, tvPose.z, tvPose.rot, g.w, g.d)
    r.addMounted({ fixture: { ...g, title: 'לובר מיזוג מעל הטלוויזיה' } }, wallPose.x, wallPose.z, tvPose.rot, 215, undefined, false)
  }
  const soff = FIXTURES.soffit
  const dz = diningPose?.z
  const west = r.mountBest(soff.w, soff.d, CEILING - soff.h, CEILING, (c) => (c.rot !== 270 ? -Infinity : dz === undefined ? 0 : -Math.abs(c.z - dz)))
  if (west) r.addMounted({ fixture: soff }, west.x, west.z, west.rot, CEILING - soff.h, undefined, false)
}

// ------------------------------------------------------------------ bathrooms, laundry, balcony

interface Pose {
  x: number
  z: number
  rot: number
}

/** Best wall-backed spot for a w x d footprint; `score` ranks the candidates that leave `minFront` cm free in front. */
function bestWallSpot(r: Room, w: number, d: number, minFront: number, score: (c: Pose, lateralMin: number, front: number) => number): Pose | null {
  let best = -Infinity
  let pose: Pose | null = null
  for (const c of r.candidates(w, d)) {
    if (!r.backOnWall(c.x, c.z, c.rot, d)) continue
    const f = frontOf(c.rot)
    const lat = { x: -f.y, y: f.x }
    const front = r.free(c.x, c.z, f, 300) - d / 2
    if (front < minFront) continue
    const L = r.free(c.x, c.z, lat, 150) - w / 2
    const R = r.free(c.x, c.z, { x: -lat.x, y: -lat.y }, 150) - w / 2
    const sc = score(c, Math.min(L, R), front)
    if (sc > best) {
      // the detected room edge is not always a drawn wall (open plans): only stand against a real wall
      const snapped = r.snapBack(c.x, c.z, c.rot, w, d)
      if (!r.wallBehind(snapped.x, snapped.z, c.rot, w, d)) continue
      best = sc
      pose = c // not snapped: the items placed beside it are fitted against this pose with the usual margin
    }
  }
  return pose
}

function furnishWet(r: Room, owned: OwnedFurniture = {}): void {
  const doors = r.doorZones.map((z) => ({ x: z.reduce((s, p) => s + p.x, 0) / z.length, y: z.reduce((s, p) => s + p.y, 0) / z.length }))
  const doorDist = (c: Pose) => (doors.length ? Math.min(...doors.map((d) => Math.hypot(d.x - c.x, d.y - c.z))) : 200)
  const place = (spec: FixtureSpec, minFront: number, score: (c: Pose, lat: number, front: number) => number) => {
    const pose = bestWallSpot(r, spec.w, spec.d, minFront, score)
    if (pose) r.addFixture(spec, pose.x, pose.z, pose.rot)
    return pose
  }

  if (r.info.kind === 'laundry') {
    place(FIXTURES.washer, 60, (_c, lat) => -lat)
    return
  }
  if (r.info.kind === 'bathroom') {
    // tub when the room can take it, otherwise a shower in a corner
    const tubOk = r.info.areaM2 >= 3.8
    const first =
      (tubOk && place(FIXTURES.bathtub, 55, (_c, lat, front) => -lat * 2 + Math.min(front, 150) * 0.2)) ||
      place(FIXTURES.shower, 60, (_c, lat) => -lat * 3)
    if (!first && tubOk) place({ ...FIXTURES.bathtub, w: 150, d: 70 }, 50, (_c, lat) => -lat)
    // a small en-suite (about 1.6 x 1.8 m): a tighter corner shower still beats none
    // (the door's 90 cm clear zone would swallow half of such a room, so it is lifted for the corner shower, which
    // only has to stay a door's reach away from the door itself)
    if (!first && !tubOk) {
      const zones = r.doorZones
      r.doorZones = []
      try {
        ;[{ s: 80, front: 50 }, { s: 75, front: 42 }].some(({ s, front }) => {
          const spec = { ...FIXTURES.shower, w: s, d: s }
          const pose = bestWallSpot(r, s, s, front, (c, lat) => (doorDist(c) < 105 ? -Infinity : -lat * 3))
          if (!pose) return false
          // the 10 cm search grid rarely lands exactly in the corner: slide the shower along its wall until it touches the side wall
          const a = degToRad(pose.rot)
          let best = { x: pose.x, z: pose.z }
          for (const dir of [1, -1]) {
            let moved = { ...best }
            for (let t = 1; t <= 70; t++) {
              const next = { x: pose.x + Math.cos(a) * t * dir, z: pose.z + Math.sin(a) * t * dir }
              if (!r.fits(next.x, next.z, pose.rot, s, s)) break
              moved = next
            }
            // both ends are corners: take the one farther from the door
            if (doorDist({ ...pose, x: moved.x, z: moved.z }) > doorDist({ ...pose, x: best.x, z: best.z })) best = moved
          }
          r.addFixture(spec, best.x, best.z, pose.rot)
          return true
        })
      } finally {
        r.doorZones = zones
      }
    }
  }
  // toilet: tucked away from the door; sink: near the door side
  place(FIXTURES.toilet, 55, (c, lat) => Math.min(doorDist(c), 300) * 0.6 - Math.min(lat, 60))
  if (r.info.areaM2 >= 1.8) {
    // the main bathroom has a powder-blue traditional vanity
    const vanity = bestWallSpot(r, FIXTURES.sink.w, FIXTURES.sink.d, 55, (c, lat) => -doorDist(c) * 0.3 - Math.min(lat, 40))
    if (vanity) r.addFixture(FIXTURES.sink, vanity.x, vanity.z, vanity.rot, r.info.kind === 'bathroom' && r.fittings ? '#a9c1d4' : undefined)
  }
  if (r.info.kind === 'bathroom' && r.fittings && r.info.areaM2 >= 4) {
    // stacked laundry tower: the washing machine with the tumble dryer on top of it
    const wash = place(FIXTURES.washer, 55, (c, lat) => -lat - Math.min(doorDist(c), 200) * 0.1)
    if (wash) r.addMounted({ fixture: FIXTURES.dryer }, wash.x, wash.z, wash.rot, FIXTURES.washer.h, undefined, true)
  }
  dressBathroom(r, owned, doorDist)
}

const centre = (z: Point[]): Point => ({ x: z.reduce((s, p) => s + p.x, 0) / z.length, y: z.reduce((s, p) => s + p.y, 0) / z.length })

/** local frame of a placed item: +u along its width, +v toward its front */
const localToPlan = (p: { xCm: number; zCm: number; rotationDeg: number }, u: number, v: number): { x: number; z: number } => {
  const a = degToRad(p.rotationDeg)
  return { x: p.xCm + u * Math.cos(a) - v * Math.sin(a), z: p.zCm + u * Math.sin(a) + v * Math.cos(a) }
}

/**
 * The small things that make a bathroom look lived in: a bath mat where you step out of the tub, a laundry basket and
 * a plant in a free corner, a toilet-roll holder at arm's reach of the toilet and a hook rack with two towels beside the
 * tub (never over the sink mirror, a window or the door).
 */
function dressBathroom(r: Room, owned: OwnedFurniture, doorDist: (c: Pose) => number): void {
  if (r.info.kind !== 'bathroom' || r.info.areaM2 < 2.5) return
  const find = (...kinds: FixtureKind[]) => r.placed.find((p) => p.fixture && !p.mounted && kinds.includes(p.fixture.kind))
  const tub = find('bathtub', 'shower')
  const toilet = find('toilet')
  const sink = find('sink')
  const floorFixtures = r.placed.filter((p) => p.fixture && !p.mounted)

  // 1) bath mat in front of the tub (centred, or slid sideways if the toilet / sink is in the way)
  if (tub?.fixture) {
    const spec = { ...FIXTURES.bath_mat, w: tub.fixture.kind === 'shower' ? 50 : 60 }
    const tries = [0, 30, -30, 55, -55].flatMap((du) => [24, 20, 28].map((gap) => ({ du, gap })))
    const hit = tries.find(({ du, gap }) => {
      const c = localToPlan(tub, du, tub.fixture!.d / 2 + gap)
      return r.fitsFlat(c.x, c.z, tub.rotationDeg, spec.w, spec.d, true)
    })
    if (hit) {
      const c = localToPlan(tub, hit.du, tub.fixture.d / 2 + hit.gap)
      r.addFlat({ fixture: spec }, c.x, c.z, tub.rotationDeg, '#c4cfc8', true)
    }
  }

  // keep the walking space in front of the big fixtures free for what comes next
  for (const p of floorFixtures) {
    if (!p.fixture) continue
    const depth = 55
    const c = localToPlan(p, 0, p.fixture.d / 2 + depth / 2)
    r.reserved.push(itemCorners({ xCm: c.x, zCm: c.z, rotationDeg: p.rotationDeg, widthCm: Math.max(p.fixture.w, 60), depthCm: depth }))
  }

  const dressFloor = (spec: FixtureSpec, minFront: number, score: (c: Pose, lat: number, front: number) => number) => {
    const pose = bestWallSpot(r, spec.w, spec.d, minFront, score)
    if (pose) r.addFixture(spec, pose.x, pose.z, pose.rot)
  }
  // 2) laundry basket tucked into a corner away from the door, 3) a plant in the brightest remaining corner
  dressFloor(FIXTURES.laundry_basket, 30, (c, lat) => -lat * 2 + Math.min(doorDist(c), 300) * 0.15)

  // 4) toilet-roll holder on the wall at arm's reach of the toilet
  if (toilet) {
    const spec = FIXTURES.toilet_roll
    const reach = (c: { x: number; z: number }) => Math.hypot(c.x - toilet.xCm, c.z - toilet.zCm)
    const pose = r.mountBest(spec.w, spec.d, 70, 70 + spec.h, (c) => (reach(c) > 55 ? -Infinity : -reach(c) - (c.rot === toilet.rotationDeg ? 35 : 0)))
    if (pose) r.addMounted({ fixture: spec }, pose.x, pose.z, pose.rot, 70)
  }

  // 5) hook rack (the owner's IKEA STOREDAMM) beside the tub, with two towels on its hooks
  const rack = owned.hookRack
  if (rack) {
    const bottom = 150
    const anchor = tub ?? sink ?? toilet
    const pose = r.mountBest(rack.width_cm, rack.depth_cm, bottom, bottom + rack.height_cm, (c) => {
      const dTub = anchor ? Math.hypot(c.x - anchor.xCm, c.z - anchor.zCm) : 0
      return -dTub - (sink ? Math.max(0, 70 - Math.hypot(c.x - sink.xCm, c.z - sink.zCm)) : 0)
    })
    if (pose) {
      r.addMounted({ product: rack }, pose.x, pose.z, pose.rot, bottom, undefined, true)
      const f = frontOf(pose.rot)
      const a = degToRad(pose.rot)
      const lx = { x: Math.cos(a), y: Math.sin(a) }
      const towels: { u: number; w: number; h: number; tint: string }[] = [
        { u: -rack.width_cm * 0.4, w: 26, h: 72, tint: '#d8c8b2' },
        { u: rack.width_cm * 0.15, w: 28, h: 64, tint: '#8fae9d' },
      ]
      for (const t of towels) {
        const spec = { ...FIXTURES.towel, w: t.w, h: t.h }
        const x = pose.x + lx.x * t.u + f.x * (rack.depth_cm / 2 + 1.2)
        const z = pose.z + lx.y * t.u + f.y * (rack.depth_cm / 2 + 1.2)
        const elev = bottom + 5 - t.h
        if (r.fitsMounted(x, z, pose.rot, spec.w, spec.d, elev, elev + t.h, false)) r.addMounted({ fixture: spec }, x, z, pose.rot, elev, t.tint)
      }
    }
  }
}

// ------------------------------------------------------------------ kitchen

function furnishKitchen(r: Room, owned: OwnedFurniture): void {
  if (r.info.areaM2 < 3) return
  const doors = r.doorZones.map(centre)
  const doorDist = (c: Pose) => (doors.length ? Math.min(...doors.map((d) => Math.hypot(d.x - c.x, d.y - c.z))) : 200)
  const fridge = owned.fridge
  const trash = owned.trashCan

  // the worktop run: as long as the room allows while still leaving a spot for the fridge at one end
  let chosen: { spec: FixtureSpec; pose: Pose; ends: number } | null = null
  let fallback: { spec: FixtureSpec; pose: Pose } | null = null
  let fridgeOnly: { spec: FixtureSpec; pose: Pose; ends: number } | null = null
  // a galley kitchen may leave less than 90 cm of walking space in front of the worktop: relax it step by step
  for (const minFront of [90, 72, 58]) {
  for (const w of [270, 240, 210, 200, 190, 180, 150]) {
    const spec = { ...FIXTURES.counter, w }
    const pose = bestWallSpot(r, spec.w, spec.d, minFront, (c, lat, front) => -lat * 2 + Math.min(front, 200) * 0.3 + Math.min(doorDist(c), 300) * 0.2)
    if (!pose) continue
    if (!fallback) fallback = { spec, pose }
    if (!fridge) {
      chosen = { spec, pose, ends: 0 }
      break
    }
    r.addFixture(spec, pose.x, pose.z, pose.rot)
    const counterPoly = r.placed[r.placed.length - 1].poly
    const endPose = (end: number) => localToPlan({ xCm: pose.x, zCm: pose.z, rotationDeg: pose.rot }, end * (spec.w / 2 + fridge.width_cm / 2 + 1), -spec.d / 2 + fridge.depth_cm / 2)
    const end = [1, -1].find((e) => {
      const c = endPose(e)
      return r.fits(c.x, c.z, pose.rot, fridge.width_cm, fridge.depth_cm, counterPoly)
    })
    // the bin goes at the other end of the run, or on the same end past the fridge
    const binFits =
      !trash ||
      (end !== undefined &&
        [-end * 1, end].some((e2) => {
          const extra = e2 === end ? fridge.width_cm + 8 : 0
          const c = localToPlan({ xCm: pose.x, zCm: pose.z, rotationDeg: pose.rot }, e2 * (spec.w / 2 + trash.width_cm / 2 + 1 + extra), -spec.d / 2 + trash.depth_cm / 2)
          return r.fits(c.x, c.z, pose.rot, trash.width_cm, trash.depth_cm, counterPoly)
        }))
    r.placed.pop()
    if (end !== undefined && binFits) {
      chosen = { spec, pose, ends: end }
      break
    }
    if (end !== undefined && !fridgeOnly) fridgeOnly = { spec, pose, ends: end }
  }
  if (chosen || fridgeOnly || fallback) break
  }
  const pick1 = chosen ?? fridgeOnly ?? (fallback ? { ...fallback, ends: 0 } : null)
  if (!pick1) return
  const { spec, pose } = pick1
  r.addFixture(spec, pose.x, pose.z, pose.rot)
  const counterPoly = r.placed[r.placed.length - 1].poly
  const base = { xCm: pose.x, zCm: pose.z, rotationDeg: pose.rot }

  // hob on the worktop (right of the sink end) with the oven built in right below it
  if (owned.hob && spec.w >= 150) {
    const hob = owned.hob
    const u = spec.w / 2 - hob.width_cm / 2 - 14
    const c = localToPlan(base, u, -spec.d / 2 + hob.depth_cm / 2 + 4)
    r.addMounted({ product: hob }, c.x, c.z, pose.rot, spec.h)
    if (owned.oven) {
      const oven = owned.oven
      const oc = localToPlan(base, u, spec.d / 2 + 1.5 - oven.depth_cm / 2)
      r.addMounted({ product: oven }, oc.x, oc.z, pose.rot, 5)
    }
  }
  // water bar on the worktop between the sink and the hob, when the gap is wide enough
  if (owned.waterBar) {
    const wb = owned.waterBar
    const sinkEdge = -spec.w / 2 + 74
    const hobEdge = owned.hob ? spec.w / 2 - (owned.hob.width_cm + 14) - 6 : spec.w / 2 - 20
    if (hobEdge - sinkEdge >= wb.width_cm + 6) {
      const c = localToPlan(base, (sinkEdge + hobEdge) / 2, -spec.d / 2 + wb.depth_cm / 2 + 3)
      r.addMounted({ product: wb }, c.x, c.z, pose.rot, spec.h)
    }
  }

  // fridge at the free end of the run, bin at the other end by the sink
  const ends = [1, -1]
  const endAt = (item: Product, end: number, extra = 0) =>
    localToPlan(base, end * (spec.w / 2 + item.width_cm / 2 + 1 + extra), -spec.d / 2 + item.depth_cm / 2)
  let fridgeEnd: number | null = null
  if (fridge) {
    for (const e of pick1.ends ? [pick1.ends, -pick1.ends] : ends) {
      const c = endAt(fridge, e)
      if (r.fits(c.x, c.z, pose.rot, fridge.width_cm, fridge.depth_cm, counterPoly)) {
        r.add(fridge, c.x, c.z, pose.rot, true)
        fridgeEnd = e
        break
      }
    }
  }
  if (trash) {
    const order: [number, number][] = fridgeEnd === null ? ends.map((e) => [e, 0]) : [[-fridgeEnd, 0], [fridgeEnd, (fridge?.width_cm ?? 0) + 8]]
    let done = false
    for (const [e, extra] of order) {
      const c = endAt(trash, e, extra)
      if (r.fits(c.x, c.z, pose.rot, trash.width_cm, trash.depth_cm, counterPoly)) {
        r.add(trash, c.x, c.z, pose.rot, true)
        done = true
        break
      }
    }
    if (!done) {
      // otherwise any free wall spot close to the worktop
      const f0 = frontOf(pose.rot)
      const spot = bestWallSpot(r, trash.width_cm, trash.depth_cm, 65, (c) => {
        const dx = c.x - pose.x
        const dz = c.z - pose.z
        const v = dx * f0.x + dz * f0.y
        // never in the walkway in front of the worktop
        if (v > spec.d / 2 + 2) return -Infinity // across the aisle would leave too narrow a walkway
        return -Math.hypot(dx, dz)
      })
      if (spot) r.add(trash, spot.x, spot.z, spot.rot, true)
    }
  }
}

// ------------------------------------------------------------------ entrance

interface Entrance {
  roomId: number
  x: number
  y: number
}

/** The front door: a door in an outer wall that has a room on one side and nothing (the stairwell) on the other. */
function findEntrance(layout: RoomLayout, walls: Wall[], openings: Opening[]): Entrance | null {
  let best: (Entrance & { width: number }) | null = null
  for (const o of openings) {
    if (o.kind !== 'door') continue
    const wall = walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = wallDir(wall)
    const c = { x: wall.x1 + d.x * o.offsetCm, y: wall.y1 + d.y * o.offsetCm }
    const n = { x: -d.y, y: d.x }
    const off = wall.thicknessCm / 2 + 25
    const a = roomAt(layout, c.x + n.x * off, c.y + n.y * off)
    const b = roomAt(layout, c.x - n.x * off, c.y - n.y * off)
    if ((a >= 0) === (b >= 0)) continue // inside-inside (interior door) or outside-outside
    const roomId = a >= 0 ? a : b
    if (layout.rooms[roomId]?.outdoor) continue
    if (!best || o.widthCm > best.width) best = { roomId, x: c.x, y: c.y, width: o.widthCm }
  }
  return best ? { roomId: best.roomId, x: best.x, y: best.y } : null
}

/** Shoe cabinet on a free wall close to the front door, the sunburst mirror hanging just above it. */
function furnishEntrance(r: Room, owned: OwnedFurniture, door: { x: number; y: number }): void {
  const cab = owned.shoeCabinet
  if (!cab) return
  const mirror = owned.mirror
  const hang = cab.height_cm + 12
  const spots = r
    .candidates(cab.width_cm, cab.depth_cm)
    .filter((c) => r.backOnWall(c.x, c.z, c.rot, cab.depth_cm))
    .map((c) => ({ c, score: -Math.abs(Math.hypot(c.x - door.x, c.z - door.y) - 110) }))
    .sort((a, b) => b.score - a.score)
  const mirrorAt = (p: Pose) => localToPlan({ xCm: p.x, zCm: p.z, rotationDeg: p.rot }, 0, -cab.depth_cm / 2 + (mirror?.depth_cm ?? 3) / 2 + 0.3)
  let first: Pose | null = null
  for (const { c } of spots.slice(0, 400)) {
    const snapped = { ...r.snapBack(c.x, c.z, c.rot, cab.width_cm, cab.depth_cm), rot: c.rot }
    if (!r.wallBehind(snapped.x, snapped.z, snapped.rot, cab.width_cm, cab.depth_cm)) continue
    if (!first) first = snapped
    if (!mirror) {
      first = snapped
      break
    }
    const m = mirrorAt(snapped)
    // the mirror must hang on clear wall: no window or door in its way at that height
    if (r.fitsMounted(m.x, m.z, snapped.rot, mirror.width_cm, mirror.depth_cm, hang, hang + mirror.height_cm, false)) {
      r.add(cab, snapped.x, snapped.z, snapped.rot)
      r.addMounted({ product: mirror }, m.x, m.z, snapped.rot, hang, undefined, false)
      entranceIntercom(r, door)
      return
    }
  }
  if (first) r.add(cab, first.x, first.z, first.rot) // no clear wall for the mirror: still put the cabinet by the door
  entranceIntercom(r, door)
}

/** The white video-intercom panel at chest height on the wall beside the front door. */
function entranceIntercom(r: Room, door: { x: number; y: number }): void {
  const ic = FIXTURES.intercom
  const spot = r.mountBest(ic.w, ic.d, 128, 128 + ic.h, (c) => -Math.abs(Math.hypot(c.x - door.x, c.z - door.y) - 120))
  if (spot) r.addMounted({ fixture: ic }, spot.x, spot.z, spot.rot, 128, undefined, false)
}

function furnishBalcony(r: Room, catalog: Catalog, variant: number, ownedSet?: Product, heater?: Product): void {
  // the covered balcony is split by a low dark marble curb: seating zone to the north (outside the living-room doors),
  // garden zone to the south (outside the kitchen window) with a swappable deck / turf / tile surface
  const { minX, maxX, minY, maxY } = r.info
  const midZ = (minY + maxY) / 2
  const spanX = maxX - minX
  const split = r.fittings && spanX >= 150 && maxY - minY >= 250
  if (split) {
    const cx = (minX + maxX) / 2
    const floorSpec = { ...FIXTURES.balcony_floor, w: spanX, d: maxY - midZ - 10 }
    r.addFlat({ fixture: floorSpec }, cx, midZ + 10 + floorSpec.d / 2, 0, 'wood', true)
    r.addFlat({ fixture: { ...FIXTURES.balcony_curb, w: spanX } }, cx, midZ, 0, undefined, true)
  }
  if (ownedSet) {
    // the bought seating set goes with its sofa against a wall and the open side facing the room, in the north zone
    let best = -Infinity
    let pose: Pose | null = null
    // first pass: north of the curb; when the set does not fit there, anywhere on the balcony
    for (const northOnly of split ? [true, false] : [false]) {
      for (const c of r.candidates(ownedSet.width_cm, ownedSet.depth_cm)) {
        if (!r.backOnWall(c.x, c.z, c.rot, ownedSet.depth_cm)) continue
        if (northOnly && c.z + ownedSet.depth_cm / 2 > midZ - 8) continue
        const f = frontOf(c.rot)
        const lat = { x: -f.y, y: f.x }
        const front = r.free(c.x, c.z, f, 300) - ownedSet.depth_cm / 2
        const L = r.free(c.x, c.z, lat, 200)
        const R = r.free(c.x, c.z, { x: -lat.x, y: -lat.y }, 200)
        const score = Math.min(front, 150) - Math.abs(L - R) * 0.5
        if (score > best) {
          best = score
          pose = c
        }
      }
      if (pose) break
    }
    if (pose) {
      r.add(ownedSet, pose.x, pose.z, pose.rot)
      if (heater) {
        // the standing patio heater in a free corner beside the seating, out of the way of the door
        const spot = bestWallSpot(r, heater.width_cm, heater.depth_cm, 40, (_c, lat, front) => -lat * 2 + Math.min(front, 150) * 0.1)
        if (spot) r.add(heater, spot.x, spot.z, spot.rot, true)
      }
      return
    }
  }
  const table = pick(catalog, 'coffee_table', (p) => p.width_cm >= 40 && p.width_cm <= 90 && p.depth_cm >= 40 && p.depth_cm <= 90 && p.height_cm <= 65, (p) => near(p.width_cm, 60), variant)
  const chair = pick(catalog, 'chair', (p) => p.width_cm <= 56 && p.depth_cm <= 62 && p.height_cm >= 70 && p.height_cm <= 110, (p) => near(p.width_cm, 45), variant)
  if (!table || !chair) return
  // open spot with room for the table and a chair on each side
  let best = -Infinity
  let pose: Pose | null = null
  for (const c of r.candidates(table.width_cm + chair.depth_cm * 2 + 30, table.depth_cm + 60, [0, 90])) {
    const room = Math.min(
      r.free(c.x, c.z, { x: 1, y: 0 }, 200), r.free(c.x, c.z, { x: -1, y: 0 }, 200),
      r.free(c.x, c.z, { x: 0, y: 1 }, 200), r.free(c.x, c.z, { x: 0, y: -1 }, 200),
    )
    if (room > best) {
      best = room
      pose = c
    }
  }
  if (!pose) return
  r.add(table, pose.x, pose.z, 0)
  const tablePoly = r.placed[r.placed.length - 1].poly
  const off = table.width_cm / 2 + chair.depth_cm / 2 + 4
  for (const side of [1, -1]) {
    const x = pose.x + (pose.rot === 0 ? off * side : 0)
    const z = pose.z + (pose.rot === 0 ? 0 : off * side)
    const rot = (Math.atan2(-(pose.x - x), pose.z - z) * 180) / Math.PI // front faces the table
    const snapped = (((Math.round(rot / 90) * 90) % 360) + 360) % 360
    if (r.fits(x, z, snapped, chair.width_cm, chair.depth_cm, tablePoly)) r.add(chair, x, z, snapped)
  }
}

// ------------------------------------------------------------------ the apartment spec: fitted kitchen, services, lights

/** Standard ceiling height of the spec (cm): hanging lights and the AC soffit are placed relative to it. */
const CEILING = 275

/**
 * The spec's L-shaped kitchen, built from separate selectable units. The south run (west to east: fridge niche with a
 * bridge cabinet above, oven tower, single-door base, 3-drawer bank under the hob with a lift-up cabinet and tiled
 * splashback above, corner base) stands against one wall; the long leg turns the corner along the perpendicular wall
 * (door base, sink base centred under the window, dishwasher, double base) with a shelf on each side of the window.
 * Returns false (nothing placed) when the room has no wall run that long, so the simpler layout can take over.
 */
function furnishKitchenL(r: Room, owned: OwnedFurniture): boolean {
  if (r.info.areaM2 < 3) return false
  const DEPTH = 60
  const modules = [
    { kind: 'fridge' as const, w: 80 },
    { kind: 'kitchen_tower' as const, w: 60 },
    { kind: 'kitchen_base' as const, w: 45 },
    { kind: 'kitchen_drawers' as const, w: 80 },
    { kind: 'kitchen_base' as const, w: 57 },
  ]
  const runW = modules.reduce((s, m) => s + m.w, 0)
  // find a wall to put the run against (probed with a short run: the long one is slid along it below)
  let found: Pose | null = null
  for (const minFront of [90, 70, 58]) {
    found = bestWallSpot(r, 200, DEPTH, minFront, (_c, lat, front) => Math.min(front, 200) * 0.3 - lat * 0.5)
    if (found) break
  }
  if (!found) return false
  const flush = r.snapBack(found.x, found.z, found.rot, 200, DEPTH)
  const rot = found.rot
  const okAt = (x: number, z: number, rt: number, w: number, d: number) =>
    r.fitsMounted(x, z, rt, w, d, 0, 85, false) && !r.doorZones.some((zn) => overlaps(r.footprint(x, z, rt, w, d), zn))

  // which end of the wall run reaches a wall that continues at a right angle (the corner)? slide the run into it
  let end = 0
  const base0 = { xCm: flush.x, zCm: flush.z, rotationDeg: rot }
  let base = base0
  // scan outward from where the wall run was found: a spot where the corner unit stands clear of the wall with a wall
  // right behind it is a corner (works whether the run starts short of it or already past it). A corner whose leg has
  // the kitchen window wins (the sink goes under it); otherwise the nearest one.
  const hasWindowOnLeg = (b: { xCm: number; zCm: number }, e: number): boolean => {
    const a = degToRad(rot)
    return r.openingZones.some((o) => {
      if (o.bottom < 60) return false
      const c = centre(o.poly)
      const dx = c.x - b.xCm
      const dz = c.y - b.zCm
      const uu = dx * Math.cos(a) + dz * Math.sin(a)
      const vv = -dx * Math.sin(a) + dz * Math.cos(a)
      return Math.abs(uu - e * (runW / 2)) <= 25 && vv > DEPTH / 2 && vv < 360
    })
  }
  let bestScore = -Infinity
  for (let k = 0; k <= 200; k++)
    for (const sgn of k === 0 ? [1] : [1, -1])
      for (const e of [1, -1]) {
        const t = k * 2 * sgn
        const rotE = (rot + e * 90 + 360) % 360
        const moved = localToPlan(base0, e * t, 0)
        const corner = localToPlan({ xCm: moved.x, zCm: moved.z, rotationDeg: rot }, e * (runW / 2 - 30), 0)
        if (r.hitsWall(corner.x, corner.z, rotE, modules[4].w, DEPTH) || !r.wallBehind(corner.x, corner.z, rotE, modules[4].w, DEPTH)) continue
        const cand = { xCm: moved.x, zCm: moved.z, rotationDeg: rot }
        const score = (hasWindowOnLeg(cand, e) ? 1000 : 0) - Math.abs(t)
        if (score > bestScore) {
          bestScore = score
          end = e
          base = cand
        }
      }
  if (!end) return false
  const rotL = (rot + end * 90 + 360) % 360

  // --- the run: laid out from the far end to the corner
  const order = end === 1 ? modules : [...modules].reverse()
  const run: { x: number; z: number; w: number; kind: (typeof modules)[number]['kind']; u: number }[] = []
  let u = -runW / 2
  for (const mod of order) {
    const c = localToPlan(base, u + mod.w / 2, 0)
    run.push({ x: c.x, z: c.z, w: mod.w, kind: mod.kind, u: u + mod.w / 2 })
    u += mod.w
  }
  const fridgeSlot = run.find((m) => m.kind === 'fridge')!
  for (const m of run) if (m.kind !== 'fridge' && !okAt(m.x, m.z, rot, m.w, DEPTH)) return false
  if (owned.fridge && !okAt(fridgeSlot.x, fridgeSlot.z, rot, fridgeSlot.w, DEPTH)) return false

  // --- the leg: along the perpendicular wall, starting just past the corner square
  const legAt = (vCentre: number, depth = DEPTH) => localToPlan(base, end * (runW / 2 - depth / 2), vCentre)
  const toLocal = (p: Point): { u: number; v: number } => {
    const a = degToRad(rot)
    const dx = p.x - base.xCm
    const dz = p.y - base.zCm
    return { u: dx * Math.cos(a) + dz * Math.sin(a), v: -dx * Math.sin(a) + dz * Math.cos(a) }
  }
  // the window above the sink: its centre and extent along the leg
  let win: { c: number; lo: number; hi: number } | null = null
  for (const o of r.openingZones) {
    if (o.bottom < 60) continue
    const pts = o.poly.map(toLocal)
    const uMid = pts.reduce((s, p) => s + p.u, 0) / pts.length
    if (Math.abs(uMid - end * (runW / 2)) > 25) continue
    const vs = pts.map((p) => p.v)
    const lo = Math.min(...vs)
    const hi = Math.max(...vs)
    if (hi < DEPTH / 2) continue
    if (!win || lo < win.lo) win = { c: (lo + hi) / 2, lo, hi }
  }
  const legMods: { kind: FixtureKind; w: number; title?: string }[] = []
  const sinkW = 90
  if (win) {
    const gap = win.c - sinkW / 2 - DEPTH / 2 // from the corner square to the sink
    if (gap >= 25) legMods.push({ kind: 'kitchen_base', w: Math.min(gap, 100) })
  } else legMods.push({ kind: 'kitchen_base', w: 45 })
  legMods.push({ kind: 'kitchen_sink', w: sinkW }, { kind: 'kitchen_dishwasher', w: 60 }, { kind: 'kitchen_base', w: 85 })
  const leg: { x: number; z: number; w: number; kind: FixtureKind; v: number }[] = []
  let v = DEPTH / 2
  for (const mod of legMods) {
    const c = legAt(v + mod.w / 2)
    if (!okAt(c.x, c.z, rotL, mod.w, DEPTH)) break
    leg.push({ x: c.x, z: c.z, w: mod.w, kind: mod.kind, v: v + mod.w / 2 })
    v += mod.w
  }

  // --- commit
  for (const m of run) {
    if (m.kind === 'fridge') continue
    const spec = { ...FIXTURES[m.kind], w: m.w }
    if (m === run[run.length - 1] || (end === -1 && m === run[0])) spec.title = 'ארון פינה'
    r.addFixture(spec, m.x, m.z, rot)
  }
  const wallV = -DEPTH / 2 // back of the run, local v
  const fridgeP = owned.fridge ? localToPlan(base, fridgeSlot.u, wallV + owned.fridge.depth_cm / 2) : null
  if (owned.fridge && fridgeP) r.add(owned.fridge, fridgeP.x, fridgeP.z, rot, true)
  const upper = FIXTURES.kitchen_upper
  const bridgeElev = Math.max((owned.fridge?.height_cm ?? 140) + 6, 150)
  // the bridge over a fridge is a full-depth cabinet, front flush with the tower beside it (not a 35 cm wall cabinet
  // the fridge would stick out under)
  const bridgeP = localToPlan(base, fridgeSlot.u, wallV + DEPTH / 2)
  r.addMounted({ fixture: { ...upper, w: fridgeSlot.w, d: DEPTH, title: 'ארון גשר מעל המקרר' } }, bridgeP.x, bridgeP.z, rot, bridgeElev, undefined, false)
  const tower = run.find((m) => m.kind === 'kitchen_tower')!
  if (owned.oven) {
    const oc = localToPlan(base, tower.u, DEPTH / 2 - owned.oven.depth_cm / 2 - 1)
    r.addMounted({ product: owned.oven }, oc.x, oc.z, rot, 45, undefined, false)
  }
  const bank = run.find((m) => m.kind === 'kitchen_drawers')!
  if (owned.hob) {
    const hc = localToPlan(base, bank.u, wallV + owned.hob.depth_cm / 2 + 4)
    r.addMounted({ product: owned.hob }, hc.x, hc.z, rot, 90, undefined, false)
  }
  const liftP = localToPlan(base, bank.u, wallV + upper.d / 2)
  r.addMounted({ fixture: { ...upper, w: bank.w, title: 'ארון הרמה מעל הכיריים' } }, liftP.x, liftP.z, rot, 150, undefined, false)
  const splash = FIXTURES.kitchen_splash
  const sp = localToPlan(base, bank.u, wallV + splash.d / 2)
  r.addMounted({ fixture: { ...splash, w: bank.w, h: 60 } }, sp.x, sp.z, rot, 90, undefined, false)

  for (const m of leg) r.addFixture({ ...FIXTURES[m.kind], w: m.w }, m.x, m.z, rotL)
  if (win) {
    // a small floating shelf with spice jars on each side of the window
    const shelf = FIXTURES.wall_shelf
    for (const vv of [win.lo - 30, win.hi + 30]) {
      if (vv < DEPTH / 2) continue
      const c = legAt(vv, shelf.d)
      if (r.fitsMounted(c.x, c.z, rotL, shelf.w, shelf.d, 120, 135, false)) r.addMounted({ fixture: shelf }, c.x, c.z, rotL, 120, undefined, false)
    }
  }
  const last = leg[leg.length - 1]
  if (owned.waterBar && last) {
    const wb = owned.waterBar
    const c = legAt(last.v, wb.depth_cm)
    r.addMounted({ product: wb }, c.x, c.z, rotL, 90, undefined, false)
  }
  if (owned.trashCan && last) {
    const bin = owned.trashCan
    for (const dv of [bin.width_cm / 2 + 4, bin.width_cm / 2 + 12]) {
      const c = legAt(last.v + last.w / 2 + dv, bin.depth_cm) 
      if (okAt(c.x, c.z, rotL, bin.width_cm, bin.depth_cm)) {
        r.add(bin, c.x, c.z, rotL, true)
        break
      }
    }
  }
  return true
}

/** Utility shaft: the white boiler and the two outdoor AC units (a big floor unit with a smaller one wall-mounted above it). */
function furnishUtility(r: Room): void {
  const boiler = FIXTURES.boiler
  const b = bestWallSpot(r, boiler.w, boiler.d, 15, (_c, lat) => -lat)
  if (b) r.addFixture(boiler, b.x, b.z, b.rot)
  const big = FIXTURES.ac_condenser
  const c = bestWallSpot(r, big.w, big.d, 15, (_p, lat) => -lat)
  if (c) {
    r.addFixture(big, c.x, c.z, c.rot)
    r.addMounted({ fixture: { ...big, w: 70, d: 30, h: 50, title: 'יחידת מיזוג קטנה' } }, c.x, c.z, c.rot, big.h + 12, undefined, false)
  }
}

/** Hallway: small round downlights along the lowered ceiling and, at the bathroom end, the white return-air grille. */
function furnishHallway(r: Room, withGrille: boolean): void {
  const p = r.repPoint()
  r.addMounted({ fixture: FIXTURES.downlight }, p.x, p.y, 0, CEILING - FIXTURES.downlight.h, undefined, false)
  if (!withGrille) return
  const g = FIXTURES.ac_grille
  const spot = r.mountBest(g.w, g.d, 225, 225 + g.h, (c) => -Math.hypot(c.x - p.x, c.z - p.y))
  if (spot) r.addMounted({ fixture: g }, spot.x, spot.z, spot.rot, 225, undefined, false)
}

/** Master bedroom: the white mini-split high on the wall right above the entrance door. */
function furnishSplit(r: Room): void {
  const door = r.doorZones.map(centre)[0]
  if (!door) return
  const s = FIXTURES.ac_split
  const elev = 226
  const spot = r.mountBest(s.w, s.d, elev, elev + s.h, (c) => -Math.hypot(c.x - door.x, c.z - door.y))
  if (spot) r.addMounted({ fixture: s }, spot.x, spot.z, spot.rot, elev, undefined, false)
}

/** MAMAD: the boxy air-filtration unit high on the wall right above its window. */
function furnishMamad(r: Room): void {
  const win = r.windows()[0]
  if (!win) return
  const f = FIXTURES.mamad_filter
  const elev = Math.min(win.top + 6, CEILING - f.h - 2)
  const spot = r.mountBest(f.w, f.d, elev, elev + f.h, (c) => -Math.hypot(c.x - win.x, c.z - win.z))
  if (spot) r.addMounted({ fixture: f }, spot.x, spot.z, spot.rot, elev, undefined, false)
}

/** Bedroom 1: the east wall is painted two-tone, a warm mustard lower half under the white upper half. */
function furnishGuest(r: Room): void {
  const spec = FIXTURES.wall_band
  const len = Math.max(60, Math.min(r.info.maxY - r.info.minY - 10, 300))
  const z = (r.info.minY + r.info.maxY) / 2
  const start = r.snapBack(r.info.maxX - 4, z, 90, 20, 1)
  if (!r.wallBehind(start.x, start.z, 90, 20, 1)) return
  r.addMounted({ fixture: { ...spec, w: len } }, start.x, start.z, 90, 0, '#d4a24c', false)
}

// ------------------------------------------------------------------ public API

function doorZones(layout: RoomLayout, room: FurnishRoom, walls: Wall[], openings: Opening[]): Point[][] {
  const zones: Point[][] = []
  for (const o of openings) {
    if (o.kind === 'window') continue // doors and broken-through passages need a clear way through
    const wall = walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = wallDir(wall)
    const c = { x: wall.x1 + d.x * o.offsetCm, y: wall.y1 + d.y * o.offsetCm }
    for (const side of [1, -1]) {
      const n = { x: -d.y * side, y: d.x * side }
      const probe = { x: c.x + n.x * (wall.thicknessCm / 2 + 20), y: c.y + n.y * (wall.thicknessCm / 2 + 20) }
      if (roomAt(layout, probe.x, probe.y) !== room.id) continue
      // swing/clear zone: door width + 20 wide, 90 deep, on this room's side
      const depth = 90
      const cx = c.x + n.x * (wall.thicknessCm / 2 + depth / 2)
      const cy = c.y + n.y * (wall.thicknessCm / 2 + depth / 2)
      const ang = (Math.atan2(d.y, d.x) * 180) / Math.PI
      zones.push(itemCorners({ xCm: cx, zCm: cy, rotationDeg: ang, widthCm: o.widthCm + 20, depthCm: depth }))
    }
  }
  return zones
}

/** Plan placements for every furnishable room. Pure: no store / network access. */
export function planFurniture(
  layout: RoomLayout,
  rooms: FurnishRoom[],
  walls: Wall[],
  openings: Opening[],
  catalog: Catalog,
  owned: OwnedFurniture = {},
  /**
   * `fittings: false` leaves out what only suits one particular apartment (default: true).
   * `keep`: items that stay in the scene (the user's own pieces): nothing is placed on top of them, and when they
   * include kitchen modules the user has fitted the kitchen by hand, so none is generated.
   */
  opts: { fittings?: boolean; keep?: Pick<PlacedItem, 'xCm' | 'zCm' | 'rotationDeg' | 'widthCm' | 'depthCm' | 'fixture'>[] } = {},
): Placement[] {
  const fittings = opts.fittings ?? true
  const keep = opts.keep ?? []
  const handKitchen = keep.some((k) => k.fixture === 'counter' || !!k.fixture?.startsWith('kitchen_'))
  // built-ins already standing in a room (the real toilet, vanity, boiler...): that room does not get a second one
  const handKinds = new Map<number, Set<FixtureKind>>()
  for (const k of keep) {
    if (!k.fixture) continue
    const id = roomAt(layout, k.xCm, k.zCm)
    if (id < 0) continue
    const set = handKinds.get(id) ?? new Set<FixtureKind>()
    set.add(k.fixture)
    // a hand-placed wall-hung vanity stands in for the generated vanity, a shower for the tub and vice versa
    if (k.fixture === 'vanity') set.add('sink')
    if (k.fixture === 'shower' || k.fixture === 'bathtub') set.add('shower').add('bathtub')
    handKinds.set(id, set)
  }
  const out: Placement[] = []
  let variant = 0
  // exact 3D wall shapes: each wall mesh sticks out half its thickness past both ends
  const wallPolys = walls
    .filter((w) => wallLength(w) >= 1)
    .map((w) => {
      const d = wallDir(w)
      const h = w.thicknessCm / 2
      return wallCorners({ ...w, x1: w.x1 - d.x * h, y1: w.y1 - d.y * h, x2: w.x2 + d.x * h, y2: w.y2 + d.y * h })
    })
    // wall sockets and switches are flat on the wall: furniture may stand in front of them
    .concat(keep.filter((k) => k.fixture !== 'socket' && k.fixture !== 'switch' && k.fixture !== 'data_point').map((k) => itemCorners(k)))
  // where the doors and windows are, with their heights: wall-mounted things (TV, hooks) must keep clear of them
  const openingZones: WallZone[] = []
  for (const o of openings) {
    const wall = walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = wallDir(wall)
    const c = { x: wall.x1 + d.x * o.offsetCm, y: wall.y1 + d.y * o.offsetCm }
    const ang = (Math.atan2(d.y, d.x) * 180) / Math.PI
    openingZones.push({
      poly: itemCorners({ xCm: c.x, zCm: c.y, rotationDeg: ang, widthCm: o.widthCm + 6, depthCm: wall.thicknessCm + 24 }),
      bottom: o.kind === 'window' ? o.sillCm : 0,
      top: o.kind === 'passage' ? Infinity : o.kind === 'door' ? o.heightCm : o.sillCm + o.heightCm,
    })
  }
  let entrance = findEntrance(layout, walls, openings)
  if (!entrance) {
    // no front door drawn in the plan: assume the entrance is at the lower-left corner of the living room
    const living = rooms.filter((r) => r.kind === 'living').sort((a, b) => b.areaM2 - a.areaM2)[0]
    if (living) entrance = { roomId: living.id, x: living.minX, y: living.maxY }
  }
  const order = [...rooms].sort((a, b) => b.areaM2 - a.areaM2)
  // open-plan flats: no separate kitchen room -> the largest living room gets the fitted kitchen
  const openPlanKitchen = rooms.some((r) => r.kind === 'kitchen') ? undefined : order.find((r) => r.kind === 'living' && r.areaM2 >= 20)
  const westHall = rooms.filter((r) => r.kind === 'hallway').sort((a, b) => a.minX - b.minX)[0]?.id
  for (const info of order) {
    const room = new Room(layout, info, wallPolys)
    room.doorZones = doorZones(layout, info, walls, openings)
    room.openingZones = openingZones
    room.fittings = fittings
    const isEntrance = entrance?.roomId === info.id
    if (isEntrance) furnishEntrance(room, owned, entrance!)
    switch (info.kind) {
      case 'living':
        if (info === openPlanKitchen && !handKitchen && !furnishKitchenL(room, owned)) furnishKitchen(room, owned)
        furnishLiving(room, catalog, variant, owned)
        break
      case 'bedroom':
      case 'master':
      case 'kids':
        furnishBedroom(room, catalog, variant, info.kind === 'master' ? owned.masterBed : undefined, owned.masterWardrobe)
        if (info.kind === 'master') furnishSplit(room)
        break
      case 'office': // the MAMAD: left empty for the owner, only its air-filtration unit is fitted
        if (!fittings) continue
        furnishMamad(room)
        break
      case 'guest': // Bedroom 1: no bed, just the two-tone east wall
        if (!fittings) continue
        furnishGuest(room)
        break
      case 'hallway':
        if (!fittings) continue
        furnishHallway(room, info.id === westHall)
        break
      case 'bathroom':
      case 'toilet':
        furnishWet(room, owned)
        break
      case 'laundry': // the utility shaft
        if (fittings) furnishUtility(room)
        else furnishWet(room, owned)
        break
      case 'kitchen':
        if (!handKitchen && !furnishKitchenL(room, owned)) furnishKitchen(room, owned)
        {
          const lamp = FIXTURES.ceiling_lamp
          const c = room.repPoint()
          room.addMounted({ fixture: lamp }, c.x, c.y, 0, CEILING - lamp.h, undefined, false)
        }
        break
      case 'balcony':
        furnishBalcony(room, catalog, variant, owned.balconySet, owned.heater)
        break
      default:
        if (!isEntrance) continue
    }
    variant++
    const hand = handKinds.get(info.id)
    for (const p of room.placed) {
      if (!fittings && p.fixture && FITTING_KINDS.has(p.fixture.kind)) continue
      if (p.fixture && hand?.has(p.fixture.kind)) continue
      out.push({
        product: p.product,
        fixture: p.fixture,
        // fitted modules sit edge to edge with odd widths (45, 57 cm): whole-cm rounding would overlap them by 0.5 cm
        xCm: p.fixture ? Math.round(p.xCm * 2) / 2 : Math.round(p.xCm),
        zCm: p.fixture ? Math.round(p.zCm * 2) / 2 : Math.round(p.zCm),
        rotationDeg: p.rotationDeg,
        elevationCm: p.elevationCm,
        tint: p.tint,
        flat: p.flat,
        dressing: p.dressing,
      })
    }
  }
  // rugs first: the 2D plan paints items in order, and a rug must lie under the furniture standing on it
  return out.sort((a, b) => Number(!!b.flat) - Number(!!a.flat))
}

export function placementsToItems(placements: Placement[]): PlacedItem[] {
  return placements.map(({ product: p, fixture: f, xCm, zCm, rotationDeg, elevationCm, tint }): PlacedItem => {
    const extra = { ...(elevationCm ? { elevationCm } : {}), ...(tint ? { tint } : {}) }
    if (f) {
      return {
        ...extra,
        id: uid('item'),
        productId: 0,
        fixture: f.kind,
        auto: true,
        xCm,
        zCm,
        rotationDeg,
        title: f.title,
        storeName: '',
        productUrl: '',
        priceIls: 0,
        category: 'other',
        widthCm: f.w,
        depthCm: f.d,
        heightCm: f.h,
        imageUrl: '',
      }
    }
    const prod = p as Product
    return {
      ...extra,
      id: uid('item'),
      productId: prod.id,
      auto: true,
      xCm,
      zCm,
      rotationDeg,
      title: prod.title,
      storeName: prod.store_name,
      productUrl: prod.product_url,
      priceIls: prod.price_ils,
      category: prod.category,
      widthCm: prod.width_cm,
      depthCm: prod.depth_cm,
      heightCm: prod.height_cm,
      imageUrl: prod.image_url,
    }
  })
}






