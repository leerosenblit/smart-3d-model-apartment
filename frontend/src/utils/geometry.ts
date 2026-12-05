// Pure 2D plan geometry. Plan space: x → right, y → down, all in centimeters.
import type { Opening, PlacedItem, Point, SceneState, Wall } from '../types'

const EPS = 1e-9

export const dist = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y)
export const wallLength = (w: Wall): number => Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
/** Wall direction angle in radians (plan space, clockwise-on-screen positive). */
export const wallAngle = (w: Wall): number => Math.atan2(w.y2 - w.y1, w.x2 - w.x1)
export const wallDir = (w: Wall): Point => {
  const l = wallLength(w) || 1
  return { x: (w.x2 - w.x1) / l, y: (w.y2 - w.y1) / l }
}
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
export const roundTo = (v: number, step: number): number => Math.round(v / step) * step

// ---------------------------------------------------------------- projection / snapping

export function projectOnSegment(p: Point, a: Point, b: Point): { t: number; point: Point; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 < EPS ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1)
  const point = { x: a.x + dx * t, y: a.y + dy * t }
  return { t, point, distance: dist(p, point) }
}

/** Doors at least this wide are drawn as sliding (glass) doors instead of hinged ones. */
export const SLIDING_DOOR_MIN_CM = 180

export const isSlidingDoor = (o: Pick<Opening, 'kind' | 'widthCm'>): boolean => o.kind === 'door' && o.widthCm >= SLIDING_DOOR_MIN_CM

/** Walls that physically exist (virtual room dividers excluded). */
export function solidWalls(walls: Wall[]): Wall[] {
  return walls.some((w) => w.virtual) ? walls.filter((w) => !w.virtual) : walls
}

export function nearestWall(
  p: Point,
  walls: Wall[],
  maxDist: number,
): { wall: Wall; offsetCm: number; point: Point; distance: number } | null {
  let best: { wall: Wall; offsetCm: number; point: Point; distance: number } | null = null
  for (const w of walls) {
    const pr = projectOnSegment(p, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })
    const d = Math.max(0, pr.distance - w.thicknessCm / 2)
    if (d <= maxDist && (!best || d < best.distance)) {
      best = { wall: w, offsetCm: pr.t * wallLength(w), point: pr.point, distance: d }
    }
  }
  return best
}

/** Snap p to the nearest wall endpoint within `threshold` cm. */
export function snapToEndpoints(p: Point, walls: Wall[], threshold: number): Point | null {
  let best: Point | null = null
  let bestD = threshold
  for (const w of walls) {
    for (const e of [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]) {
      const d = dist(p, e)
      if (d <= bestD) {
        best = e
        bestD = d
      }
    }
  }
  return best
}

/** 90° orthogonal snap relative to `from`: keep the dominant axis, zero the other. */
export function orthoSnap(from: Point, p: Point): Point {
  const dx = p.x - from.x
  const dy = p.y - from.y
  return Math.abs(dx) >= Math.abs(dy) ? { x: p.x, y: from.y } : { x: from.x, y: p.y }
}

// ---------------------------------------------------------------- wall drawing snaps

export type WallSnapKind = 'endpoint' | 'wall' | 'align' | 'grid' | 'free'
export interface WallSnap {
  point: Point
  kind: WallSnapKind
  /** dashed helper lines to draw (alignment with an existing corner) */
  guides: { a: Point; b: Point }[]
}

/** Where a straight line (y = c when `horizontal`, else x = c) crosses a wall's centre line, as the free coordinate. */
function axisCrossing(horizontal: boolean, c: number, w: Wall): number | null {
  const [a1, a2, b1, b2] = horizontal ? [w.y1, w.y2, w.x1, w.x2] : [w.x1, w.x2, w.y1, w.y2]
  if (Math.abs(a2 - a1) < 0.5) return null // parallel to the line
  const t = (c - a1) / (a2 - a1)
  if (t < -EPS || t > 1 + EPS) return null
  return b1 + t * (b2 - b1)
}

/**
 * Snap a wall-drawing point. In order: an existing wall corner; with `from` + ortho, a point on the straight
 * line from `from` where it meets another wall's centre line or lines up with a corner; without them, the
 * centre line of the wall under the cursor; then corner alignment per axis; then the grid.
 */
export function snapWallPoint(
  p: Point,
  walls: Wall[],
  o: { from?: Point; ortho: boolean; grid: number; thr: number; exclude?: Set<string> },
): WallSnap {
  const ws = o.exclude ? walls.filter((w) => !o.exclude!.has(w.id)) : walls
  const e = snapToEndpoints(p, ws, o.thr)
  if (e) return { point: { ...e }, kind: 'endpoint', guides: [] }
  const ends = ws.flatMap((w) => [
    { x: w.x1, y: w.y1 },
    { x: w.x2, y: w.y2 },
  ])
  const g = (v: number) => (o.grid ? roundTo(v, o.grid) : v)

  if (o.from && o.ortho) {
    const horizontal = Math.abs(p.x - o.from.x) >= Math.abs(p.y - o.from.y)
    const c = horizontal ? o.from.y : o.from.x
    const m = horizontal ? p.x : p.y
    const at = (v: number): Point => (horizontal ? { x: v, y: c } : { x: c, y: v })
    let best: { v: number; d: number; kind: WallSnapKind; guide?: Point } | null = null
    for (const w of ws) {
      const v = axisCrossing(horizontal, c, w)
      if (v === null) continue
      const d = Math.abs(v - m) - w.thicknessCm / 2
      if (d <= o.thr && (!best || d < best.d)) best = { v, d, kind: 'wall' }
    }
    for (const q of ends) {
      const v = horizontal ? q.x : q.y
      const d = Math.abs(v - m)
      if (Math.abs(v - (horizontal ? o.from.x : o.from.y)) < 1) continue // the start corner itself
      if (d <= o.thr && (!best || d < best.d - 0.01)) best = { v, d, kind: 'align', guide: q }
    }
    if (best) {
      const pt = at(best.v)
      return { point: pt, kind: best.kind, guides: best.guide ? [{ a: best.guide, b: pt }] : [] }
    }
    return { point: at(g(m)), kind: o.grid ? 'grid' : 'free', guides: [] }
  }

  // free point: onto the centre line of the wall under / next to the cursor
  const hit = nearestWall(p, ws, o.thr)
  if (hit) {
    const w = hit.wall
    const len = wallLength(w)
    const d = wallDir(w)
    let off = hit.offsetCm
    // close to the wall's own end: take the corner itself, never a grid step just short of it
    const reach = Math.max(o.thr * 1.5, w.thicknessCm)
    if (off <= reach || len - off <= reach) {
      const q = off <= len - off ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 }
      return { point: q, kind: 'endpoint', guides: [] }
    }
    const axisX = Math.abs(d.y) < 1e-6
    const axisY = Math.abs(d.x) < 1e-6
    // line up with a corner along the wall if one is close, else round to the grid when the wall is straight
    let guide: Point | undefined
    for (const q of ends) {
      const qo = (q.x - w.x1) * d.x + (q.y - w.y1) * d.y
      if (qo > 0.5 && qo < len - 0.5 && Math.abs(qo - off) <= o.thr && dist(q, { x: w.x1 + d.x * qo, y: w.y1 + d.y * qo }) > 1) {
        off = qo
        guide = q
        break
      }
    }
    if (!guide && o.grid && (axisX || axisY)) {
      const along = axisX ? w.x1 + d.x * off : w.y1 + d.y * off
      const r = g(along)
      off = clamp(axisX ? (r - w.x1) / d.x : (r - w.y1) / d.y, 0, len)
    }
    const pt = { x: w.x1 + d.x * off, y: w.y1 + d.y * off }
    return { point: pt, kind: 'wall', guides: guide ? [{ a: guide, b: pt }] : [] }
  }

  let x = p.x
  let y = p.y
  let gx: Point | undefined
  let gy: Point | undefined
  for (const q of ends) {
    if (Math.abs(q.x - p.x) <= o.thr && (!gx || Math.abs(q.x - p.x) < Math.abs(gx.x - p.x))) gx = q
    if (Math.abs(q.y - p.y) <= o.thr && (!gy || Math.abs(q.y - p.y) < Math.abs(gy.y - p.y))) gy = q
  }
  x = gx ? gx.x : g(x)
  y = gy ? gy.y : g(y)
  const pt = { x, y }
  const guides = [gx, gy].filter((q): q is Point => !!q).map((q) => ({ a: q, b: pt }))
  return { point: pt, kind: guides.length ? 'align' : o.grid ? 'grid' : 'free', guides }
}

/**
 * Thickness for a new wall from a to b: an existing wall it continues in a straight line (same centre line,
 * touching or overlapping) lends its thickness, so the two read as one wall without a step.
 */
export function continuedWallThickness(a: Point, b: Point, walls: Wall[], fallback: number): number {
  const len = dist(a, b)
  if (len < 1) return fallback
  const ux = (b.x - a.x) / len
  const uy = (b.y - a.y) / len
  for (const w of walls) {
    const d = wallDir(w)
    if (Math.abs(d.x * uy - d.y * ux) > 0.02) continue // not parallel
    const off = (q: Point) => Math.abs((q.x - w.x1) * -d.y + (q.y - w.y1) * d.x)
    if (off(a) > 1 || off(b) > 1) continue // parallel but beside it
    const wl = wallLength(w)
    const along = (q: Point) => (q.x - w.x1) * d.x + (q.y - w.y1) * d.y
    const lo = Math.min(along(a), along(b))
    const hi = Math.max(along(a), along(b))
    if (hi >= -1 && lo <= wl + 1) return w.thicknessCm
  }
  return fallback
}

/** Every wall end that sits on the given point (walls joined at a corner move together). */
export function endsAt(p: Point, walls: Wall[], tol = 0.5): { id: string; end: 1 | 2 }[] {
  const out: { id: string; end: 1 | 2 }[] = []
  for (const w of walls) {
    if (dist(p, { x: w.x1, y: w.y1 }) <= tol) out.push({ id: w.id, end: 1 })
    else if (dist(p, { x: w.x2, y: w.y2 }) <= tol) out.push({ id: w.id, end: 2 })
  }
  return out
}

// ---------------------------------------------------------------- polygons

export const wallCorners = (w: Wall): Point[] => {
  const d = wallDir(w)
  const nx = -d.y * (w.thicknessCm / 2)
  const ny = d.x * (w.thicknessCm / 2)
  return [
    { x: w.x1 + nx, y: w.y1 + ny },
    { x: w.x2 + nx, y: w.y2 + ny },
    { x: w.x2 - nx, y: w.y2 - ny },
    { x: w.x1 - nx, y: w.y1 - ny },
  ]
}

export const degToRad = (d: number): number => (d * Math.PI) / 180

export function itemCorners(
  it: Pick<PlacedItem, 'xCm' | 'zCm' | 'rotationDeg' | 'widthCm' | 'depthCm'>,
): Point[] {
  const a = degToRad(it.rotationDeg)
  const c = Math.cos(a)
  const s = Math.sin(a)
  const hw = it.widthCm / 2
  const hd = it.depthCm / 2
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([x, y]) => ({ x: it.xCm + x * c - y * s, y: it.zCm + x * s + y * c }))
}

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Ray (origin + t·dir, t ≥ 0) vs segment ab. Returns t or null. */
export function raySegment(origin: Point, dir: Point, a: Point, b: Point): number | null {
  const ex = b.x - a.x
  const ey = b.y - a.y
  const denom = dir.x * ey - dir.y * ex
  if (Math.abs(denom) < EPS) return null
  const ox = a.x - origin.x
  const oy = a.y - origin.y
  const t = (ox * ey - oy * ex) / denom
  const u = (ox * dir.y - oy * dir.x) / denom
  if (t >= 0 && u >= 0 && u <= 1) return t
  return null
}

export function rayPolygon(origin: Point, dir: Point, poly: Point[]): number | null {
  let best: number | null = null
  for (let i = 0; i < poly.length; i++) {
    const t = raySegment(origin, dir, poly[i], poly[(i + 1) % poly.length])
    if (t !== null && (best === null || t < best)) best = t
  }
  return best
}

// ---------------------------------------------------------------- clearance

export interface Clearance {
  /** side name in the item's local frame */
  side: 'front' | 'back' | 'left' | 'right'
  from: Point
  to: Point
  cm: number
  /** what was hit */
  target: 'wall' | 'item'
}

const MAX_CLEARANCE = 600

/**
 * Distance from each side of the selected item to the nearest wall/other item,
 * cast outward from the midpoint of each edge. Shared by 2D and 3D overlays.
 */
export function computeClearances(item: PlacedItem, scene: Pick<SceneState, 'walls' | 'placedItems'>): Clearance[] {
  const a = degToRad(item.rotationDeg)
  const ux = { x: Math.cos(a), y: Math.sin(a) } // local +x (width axis)
  const uz = { x: -Math.sin(a), y: Math.cos(a) } // local +z (depth axis)
  const c = { x: item.xCm, y: item.zCm }
  const sides: { side: Clearance['side']; dir: Point; half: number }[] = [
    { side: 'right', dir: ux, half: item.widthCm / 2 },
    { side: 'left', dir: { x: -ux.x, y: -ux.y }, half: item.widthCm / 2 },
    { side: 'back', dir: { x: -uz.x, y: -uz.y }, half: item.depthCm / 2 },
    { side: 'front', dir: uz, half: item.depthCm / 2 },
  ]
  const obstacles: { poly: Point[]; target: 'wall' | 'item' }[] = [
    ...solidWalls(scene.walls).map((w) => ({ poly: wallCorners(w), target: 'wall' as const })),
    ...scene.placedItems
      .filter((o) => o.id !== item.id && o.fixture !== 'socket' && o.fixture !== 'switch' && o.fixture !== 'data_point')
      .map((o) => ({ poly: itemCorners(o), target: 'item' as const })),
  ]
  const out: Clearance[] = []
  for (const s of sides) {
    const from = { x: c.x + s.dir.x * s.half, y: c.y + s.dir.y * s.half }
    let best: { t: number; target: 'wall' | 'item' } | null = null
    for (const ob of obstacles) {
      if (pointInPolygon(from, ob.poly)) {
        best = { t: 0, target: ob.target }
        break
      }
      const t = rayPolygon(from, s.dir, ob.poly)
      if (t !== null && t <= MAX_CLEARANCE && (!best || t < best.t)) best = { t, target: ob.target }
    }
    if (best) {
      out.push({
        side: s.side,
        from,
        to: { x: from.x + s.dir.x * best.t, y: from.y + s.dir.y * best.t },
        cm: best.t,
        target: best.target,
      })
    }
  }
  return out
}

// ---------------------------------------------------------------- item snapping

/** Snap an item's center so its edge sits flush against a nearby wall face. */
export function snapItemToWalls(
  item: Pick<PlacedItem, 'xCm' | 'zCm' | 'rotationDeg' | 'widthCm' | 'depthCm'>,
  walls: Wall[],
  threshold = 10,
): Point {
  const corners = itemCorners(item)
  const c = { x: item.xCm, y: item.zCm }
  let best: { shift: Point; mag: number } | null = null
  for (const w of solidWalls(walls)) {
    const len = wallLength(w)
    if (len < 1) continue
    const u = wallDir(w)
    const n = { x: -u.y, y: u.x }
    const s = (c.x - w.x1) * u.x + (c.y - w.y1) * u.y
    let hu = 0
    let hn = 0
    for (const p of corners) {
      hu = Math.max(hu, Math.abs((p.x - c.x) * u.x + (p.y - c.y) * u.y))
      hn = Math.max(hn, Math.abs((p.x - c.x) * n.x + (p.y - c.y) * n.y))
    }
    if (s + hu < -threshold || s - hu > len + threshold) continue
    const off = (c.x - w.x1) * n.x + (c.y - w.y1) * n.y
    const side = off >= 0 ? 1 : -1
    const desired = side * (w.thicknessCm / 2 + hn)
    const delta = desired - off
    const mag = Math.abs(delta)
    if (mag <= threshold && (!best || mag < best.mag)) {
      best = { shift: { x: n.x * delta, y: n.y * delta }, mag }
    }
  }
  return best ? { x: c.x + best.shift.x, y: c.y + best.shift.y } : c
}

// ---------------------------------------------------------------- openings / wall cutouts

export interface WallCutouts {
  /** openings that reach the floor (doors): carved from the bottom edge of the wall profile */
  notches: { x0: number; x1: number; top: number }[]
  /** openings with a sill (windows): rectangular holes */
  holes: { x0: number; x1: number; y0: number; y1: number }[]
  /** broken-through stretches (passages): no wall at all, floor to ceiling */
  gaps: { x0: number; x1: number }[]
}

/** [a, b] ranges minus the `cut` ranges. */
function subtractRanges(ranges: [number, number][], cut: [number, number][]): [number, number][] {
  let out = ranges
  for (const [c0, c1] of cut) {
    out = out.flatMap(([a, b]): [number, number][] => {
      if (c1 <= a || c0 >= b) return [[a, b]]
      const r: [number, number][] = []
      if (c0 > a) r.push([a, c0])
      if (c1 < b) r.push([c1, b])
      return r
    })
  }
  return out
}

function mergeIntervals(iv: [number, number][]): [number, number][] {
  const s = [...iv].sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  for (const cur of s) {
    const last = out[out.length - 1]
    if (last && cur[0] <= last[1]) last[1] = Math.max(last[1], cur[1])
    else out.push([cur[0], cur[1]])
  }
  return out
}

/**
 * Compute door notches and window holes for a wall profile of length `length` and height `height`
 * (all centimeters, x measured from the wall start; callers add any end-extension offset).
 * Overlapping openings are merged; windows are clipped so they never overlap doors.
 */
export function computeWallCutouts(openings: Opening[], length: number, height: number): WallCutouts {
  const margin = 1
  const doors: [number, number][] = []
  const windows: { x0: number; x1: number; y0: number; y1: number }[] = []
  const doorTop = new Map<string, number>()
  const passages: [number, number][] = []
  for (const o of openings) {
    if (o.kind === 'passage') {
      const x0 = clamp(o.offsetCm - o.widthCm / 2, 0, length)
      const x1 = clamp(o.offsetCm + o.widthCm / 2, 0, length)
      if (x1 - x0 >= 2) passages.push([x0, x1])
      continue
    }
    const x0 = clamp(o.offsetCm - o.widthCm / 2, margin, length - margin)
    const x1 = clamp(o.offsetCm + o.widthCm / 2, margin, length - margin)
    if (x1 - x0 < 2) continue
    const y0 = Math.max(0, o.sillCm)
    const y1 = Math.min(height - 1, o.sillCm + o.heightCm)
    if (y1 - y0 < 2) continue
    if (y0 <= 0.5) {
      doors.push([x0, x1])
      doorTop.set(`${x0}:${x1}`, y1)
    } else {
      windows.push({ x0, x1, y0, y1 })
    }
  }
  // Doors: merge overlaps; notch height = the tallest door in each merged group.
  const merged = mergeIntervals(doors)
  const notches = merged.map(([x0, x1]) => {
    let top = 0
    for (const [k, v] of doorTop) {
      const [a, b] = k.split(':').map(Number)
      if (a < x1 && b > x0) top = Math.max(top, v)
    }
    return { x0, x1, top }
  })
  // Windows: subtract door ranges, then merge overlaps between windows of the same sill/height only
  const holes: WallCutouts['holes'] = []
  for (const win of windows) {
    let pieces: [number, number][] = [[win.x0, win.x1]]
    for (const [dx0, dx1] of merged) {
      pieces = pieces.flatMap(([a, b]) => {
        if (dx1 <= a || dx0 >= b) return [[a, b] as [number, number]]
        const r: [number, number][] = []
        if (dx0 - a > 5) r.push([a, dx0 - 2])
        if (b - dx1 > 5) r.push([dx1 + 2, b])
        return r
      })
    }
    for (const [a, b] of pieces) if (b - a >= 5) holes.push({ x0: a, x1: b, y0: win.y0, y1: win.y1 })
  }
  // Remove overlapping window holes (keep earlier hole, trim later one)
  holes.sort((p, q) => p.x0 - q.x0)
  const clean: WallCutouts['holes'] = []
  for (const h of holes) {
    const prev = clean[clean.length - 1]
    if (prev && h.x0 < prev.x1 + 2) {
      if (h.x1 - (prev.x1 + 2) >= 5) clean.push({ ...h, x0: prev.x1 + 2 })
    } else clean.push(h)
  }
  // a broken-through stretch takes everything in it: door notches and window holes are cut back to its edges
  const gaps = mergeIntervals(passages)
  if (!gaps.length) return { notches, holes: clean, gaps: [] }
  return {
    notches: notches.flatMap((n) =>
      subtractRanges([[n.x0, n.x1]], gaps).filter(([a, b]) => b - a >= 2).map(([x0, x1]) => ({ x0, x1, top: n.top })),
    ),
    holes: clean.flatMap((h) =>
      subtractRanges([[h.x0, h.x1]], gaps).filter(([a, b]) => b - a >= 5).map(([x0, x1]) => ({ ...h, x0, x1 })),
    ),
    gaps: gaps.map(([x0, x1]) => ({ x0, x1 })),
  }
}

/** Bounding box of walls + items (plan cm). Falls back to a default room-sized box. */
export function sceneBounds(scene: Pick<SceneState, 'walls' | 'placedItems'>): {
  minX: number; minY: number; maxX: number; maxY: number
} {
  const pts: Point[] = []
  for (const w of scene.walls) pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })
  for (const it of scene.placedItems) pts.push(...itemCorners(it))
  if (!pts.length) return { minX: 0, minY: 0, maxX: 800, maxY: 600 }
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxX: Math.max(...pts.map((p) => p.x)),
    maxY: Math.max(...pts.map((p) => p.y)),
  }
}

// ---------------------------------------------------------------- walk-through collision

/**
 * Convex polygons the walking camera cannot enter: wall segments (door gaps are left open,
 * windows stay solid) and furniture taller than 15 cm (rugs are walkable).
 */
export function buildWalkColliders(
  scene: Pick<SceneState, 'walls' | 'openings' | 'placedItems'>,
): Point[][] {
  const polys: Point[][] = []
  for (const w of solidWalls(scene.walls)) {
    const len = wallLength(w)
    if (len < 1) continue
    const u = wallDir(w)
    const half = w.thicknessCm / 2
    const n = { x: -u.y * half, y: u.x * half }
    let solid: [number, number][] = [[-half, len + half]]
    for (const o of scene.openings) {
      if (o.wallId !== w.id || o.sillCm > 5) continue // windows block movement
      const d0 = o.offsetCm - o.widthCm / 2
      const d1 = o.offsetCm + o.widthCm / 2
      solid = solid.flatMap(([a, b]): [number, number][] => {
        if (d1 <= a || d0 >= b) return [[a, b]]
        const out: [number, number][] = []
        if (d0 > a) out.push([a, d0])
        if (d1 < b) out.push([d1, b])
        return out
      })
    }
    for (const [s, e] of solid) {
      if (e - s < 1) continue
      const p0 = { x: w.x1 + u.x * s, y: w.y1 + u.y * s }
      const p1 = { x: w.x1 + u.x * e, y: w.y1 + u.y * e }
      polys.push([
        { x: p0.x + n.x, y: p0.y + n.y },
        { x: p1.x + n.x, y: p1.y + n.y },
        { x: p1.x - n.x, y: p1.y - n.y },
        { x: p0.x - n.x, y: p0.y - n.y },
      ])
    }
  }
  for (const it of scene.placedItems) if (it.heightCm >= 15) polys.push(itemCorners(it))
  return polys
}

function closestOnPolygon(p: Point, poly: Point[]): { point: Point; distance: number } {
  let best = { point: poly[0], distance: Infinity }
  for (let i = 0; i < poly.length; i++) {
    const pr = projectOnSegment(p, poly[i], poly[(i + 1) % poly.length])
    if (pr.distance < best.distance) best = { point: pr.point, distance: pr.distance }
  }
  return best
}

/** Push a circle (center p, radius r) out of all convex polygons. */
export function resolveCircleCollisions(p: Point, r: number, polys: Point[][]): Point {
  let pos = p
  for (let pass = 0; pass < 3; pass++) {
    for (const poly of polys) {
      const inside = pointInPolygon(pos, poly)
      const { point: q, distance } = closestOnPolygon(pos, poly)
      if (!inside && distance >= r) continue
      const dx = inside ? q.x - pos.x : pos.x - q.x
      const dy = inside ? q.y - pos.y : pos.y - q.y
      const len = Math.hypot(dx, dy) || 1
      pos = { x: q.x + (dx / len) * r, y: q.y + (dy / len) * r }
    }
  }
  return pos
}

/**
 * Pick a sensible spawn point for the walk-through: the open spot (on a coarse grid) whose
 * 8 surrounding rays all hit a wall, preferring roomy spots far from walls — i.e. the middle of
 * the biggest enclosed room rather than the bounding-box center (which may be outside the plan).
 */
export function findWalkStart(
  wallPolys: Point[][],
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  fallback: Point,
): Point {
  if (wallPolys.length === 0) return fallback
  const dirs: Point[] = Array.from({ length: 8 }, (_, i) => ({
    x: Math.cos((i * Math.PI) / 4),
    y: Math.sin((i * Math.PI) / 4),
  }))
  const step = 40
  let best: { p: Point; score: number } | null = null
  for (let x = bounds.minX; x <= bounds.maxX; x += step) {
    for (let y = bounds.minY; y <= bounds.maxY; y += step) {
      const p = { x, y }
      if (wallPolys.some((poly) => pointInPolygon(p, poly))) continue
      let min = Infinity
      let sum = 0
      let enclosed = true
      for (const d of dirs) {
        let hit: number | null = null
        for (const poly of wallPolys) {
          const t = rayPolygon(p, d, poly)
          if (t !== null && (hit === null || t < hit)) hit = t
        }
        if (hit === null || hit > 1500) {
          enclosed = false
          break
        }
        min = Math.min(min, hit)
        sum += hit
      }
      if (!enclosed || min < 45) continue
      const score = min * 2 + sum / 8
      if (!best || score > best.score) best = { p, score }
    }
  }
  return best ? best.p : fallback
}

// ---- joining straight wall runs

/** Two walls make one straight run when they are parallel, on the same line, equally thick and meet end to end. */
function straightJoin(a: Wall, b: Wall, tol = 1): { aEnd: 1 | 2; bFar: Point } | null {
  if (Math.abs(a.thicknessCm - b.thicknessCm) > 0.5) return null
  const la = wallLength(a)
  const lb = wallLength(b)
  if (la < tol || lb < tol) return null
  const da = wallDir(a)
  const db = wallDir(b)
  if (Math.abs(da.x * db.y - da.y * db.x) > 0.01) return null
  const ea: Point[] = [{ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 }]
  const eb: Point[] = [{ x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }]
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      if (dist(ea[i], eb[j]) > tol) continue
      const far = eb[1 - j]
      // b's far end has to be on a's line and beyond the shared corner (they touch, not overlap)
      const rel = { x: far.x - a.x1, y: far.y - a.y1 }
      if (Math.abs(rel.x * da.y - rel.y * da.x) > 0.5) return null
      const along = rel.x * da.x + rel.y * da.y
      if (i === 1 ? along <= la + tol / 2 : along >= -tol / 2) return null
      return { aEnd: (i + 1) as 1 | 2, bFar: far }
    }
  }
  return null
}

/**
 * Joins every wall that continues another in a straight line into one wall (e.g. a wall drawn on from the end of an
 * existing one). The surviving wall keeps its id and direction; openings on either piece stay where they are in the room.
 * `only` limits it to joins that involve these walls (default: all walls).
 */
export function joinStraightWalls(
  walls: Wall[],
  openings: Opening[],
  only?: Iterable<string>,
): { walls: Wall[]; openings: Opening[]; changed: boolean } {
  let ws = walls.slice()
  let os = openings
  const focus = only ? new Set(only) : null
  const fresh = new Set(only ?? [])
  let changed = false
  for (let guard = 0; guard < 200; guard++) {
    let hit: { a: Wall; b: Wall; aEnd: 1 | 2; bFar: Point } | null = null
    outer: for (const a of ws) {
      for (const b of ws) {
        if (a === b || (focus && !focus.has(a.id) && !focus.has(b.id))) continue
        // keep the wall that was there first (not in `only`) so its id and openings stay put
        if (fresh.has(a.id) && !fresh.has(b.id)) continue
        const j = straightJoin(a, b)
        if (j) {
          hit = { a, b, ...j }
          break outer
        }
      }
    }
    if (!hit) break
    const { a, b, aEnd, bFar } = hit
    const merged: Wall = aEnd === 2 ? { ...a, x2: bFar.x, y2: bFar.y } : { ...a, x1: bFar.x, y1: bFar.y }
    const len = wallLength(merged)
    const md = wallDir(merged)
    os = os.map((o) => {
      const src = o.wallId === a.id ? a : o.wallId === b.id ? b : null
      if (!src) return o
      const sd = wallDir(src)
      const cx = src.x1 + sd.x * o.offsetCm
      const cy = src.y1 + sd.y * o.offsetCm
      const off = (cx - merged.x1) * md.x + (cy - merged.y1) * md.y
      return { ...o, wallId: a.id, offsetCm: Math.max(0, Math.min(len, Math.round(off * 10) / 10)) }
    })
    ws = ws.filter((w) => w !== b).map((w) => (w === a ? merged : w))
    if (focus && focus.has(b.id)) focus.add(a.id)
    changed = true
  }
  return { walls: changed ? ws : walls, openings: changed ? os : openings, changed }
}
