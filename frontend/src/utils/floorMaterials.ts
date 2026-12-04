// Procedural floor materials, painted with the 2D canvas API (no image assets needed).
// Every pattern tile is drawn at 1 pixel = 1 cm so it can be scaled to any floor texture resolution.
import type { FloorMaterialId } from '../types'

export interface FloorMaterial {
  id: FloorMaterialId
  label: string
  /** physical size of one repeating pattern tile in cm */
  tileCm: number
  roughness: number
}

export const FLOOR_MATERIALS: FloorMaterial[] = [
  { id: 'oak', label: 'פרקט אלון', tileCm: 240, roughness: 0.55 },
  { id: 'walnut', label: 'פרקט אגוז', tileCm: 240, roughness: 0.5 },
  { id: 'herringbone', label: 'פרקט אדרה (הרינגבון)', tileCm: 80, roughness: 0.55 },
  { id: 'tile_white', label: 'אריחים לבנים', tileCm: 120, roughness: 0.35 },
  { id: 'tile_beige', label: 'אריחים בז׳', tileCm: 90, roughness: 0.4 },
  { id: 'tile_greige', label: 'פורצלן 80×80 גריז׳', tileCm: 160, roughness: 0.45 },
  { id: 'moroccan', label: 'אריחי מרוקאי שחור-לבן', tileCm: 80, roughness: 0.35 },
  { id: 'porcelain_gray', label: 'פורצלן אפור 60×120', tileCm: 240, roughness: 0.4 },
  { id: 'marble', label: 'פורצלן דמוי שיש', tileCm: 160, roughness: 0.2 },
  { id: 'wood_porcelain', label: 'פורצלן דמוי עץ', tileCm: 240, roughness: 0.5 },
  { id: 'terrazzo', label: 'טרצו', tileCm: 120, roughness: 0.45 },
  { id: 'concrete', label: 'בטון מוחלק', tileCm: 256, roughness: 0.8 },
  { id: 'carpet', label: 'שטיח קיר-לקיר', tileCm: 128, roughness: 1 },
]

export const materialInfo = (id: FloorMaterialId): FloorMaterial =>
  FLOOR_MATERIALS.find((m) => m.id === id) ?? FLOOR_MATERIALS[0]

/** Small rooms are usually bathrooms/toilets → tile; everything else → oak parquet. */
export const autoMaterial = (areaCm2: number): FloorMaterialId => (areaCm2 < 60000 ? 'tile_white' : 'oak')

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, density: number, rand: () => number, a = 0.07) {
  const n = Math.floor(w * h * density)
  for (let i = 0; i < n; i++) {
    const dark = rand() < 0.5
    ctx.fillStyle = dark ? `rgba(0,0,0,${a * rand()})` : `rgba(255,255,255,${a * rand()})`
    ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 1, 1)
  }
}

function paintPlanks(hue: number, sat: number, light: number, seed: number): HTMLCanvasElement {
  const S = 240
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(seed)
  const rowH = 15
  for (let row = 0; row < S / rowH; row++) {
    // plank lengths that wrap exactly to S so the tile repeats seamlessly
    const lens: number[] = []
    let sum = 0
    while (sum < S) {
      const l = Math.min(S - sum, 70 + Math.floor(rand() * 60))
      lens.push(S - sum - l < 25 ? S - sum : l)
      sum += lens[lens.length - 1]
    }
    let x = 0
    for (const len of lens) {
      const y = row * rowH
      const l = light + (rand() - 0.5) * 9
      ctx.fillStyle = `hsl(${hue + (rand() - 0.5) * 5}, ${sat + (rand() - 0.5) * 6}%, ${l}%)`
      ctx.fillRect(x, y, len, rowH)
      // wood grain
      for (let g = 0; g < 6; g++) {
        const gy = y + 1 + rand() * (rowH - 2)
        ctx.strokeStyle = `rgba(70,40,15,${0.07 + rand() * 0.13})`
        ctx.lineWidth = 0.6 + rand() * 0.6
        ctx.beginPath()
        ctx.moveTo(x, gy)
        const segs = 4
        for (let k = 1; k <= segs; k++) ctx.lineTo(x + (len * k) / segs, gy + (rand() - 0.5) * 1.6)
        ctx.stroke()
      }
      // soft highlight along the top of each plank
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH)
      grad.addColorStop(0, 'rgba(255,255,255,0.10)')
      grad.addColorStop(0.5, 'rgba(255,255,255,0)')
      grad.addColorStop(1, 'rgba(0,0,0,0.08)')
      ctx.fillStyle = grad
      ctx.fillRect(x, y, len, rowH)
      // joints
      ctx.fillStyle = 'rgba(40,25,10,0.5)'
      ctx.fillRect(x, y, 1, rowH)
      x += len
    }
    ctx.fillStyle = 'rgba(40,25,10,0.38)'
    ctx.fillRect(0, row * rowH, S, 1)
  }
  return c
}

function paintTiles(tileCm: number, count: number, base: [number, number, number], grout: string, seed: number): HTMLCanvasElement {
  const S = tileCm * count
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(seed)
  for (let i = 0; i < count; i++)
    for (let j = 0; j < count; j++) {
      const k = 1 + (rand() - 0.5) * 0.045
      ctx.fillStyle = `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`
      ctx.fillRect(i * tileCm, j * tileCm, tileCm, tileCm)
      const grad = ctx.createLinearGradient(i * tileCm, j * tileCm, (i + 1) * tileCm, (j + 1) * tileCm)
      grad.addColorStop(0, 'rgba(255,255,255,0.10)')
      grad.addColorStop(1, 'rgba(0,0,0,0.05)')
      ctx.fillStyle = grad
      ctx.fillRect(i * tileCm, j * tileCm, tileCm, tileCm)
    }
  speckle(ctx, S, S, 0.12, rand, 0.06)
  ctx.fillStyle = grout
  for (let i = 0; i <= count; i++) {
    ctx.fillRect(i * tileCm - 0.9, 0, 1.8, S)
    ctx.fillRect(0, i * tileCm - 0.9, S, 1.8)
  }
  return c
}

/** Black-and-white encaustic tiles, 20 cm each: a four-point star over a ring, framed by a thin border. */
function paintMoroccan(): HTMLCanvasElement {
  const T = 20
  const n = 4
  const S = T * n
  const [c, ctx] = makeCanvas(S, S)
  ctx.fillStyle = '#f2f0ec'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = i * T
      const y = j * T
      const cx = x + T / 2
      const cy = y + T / 2
      ctx.strokeStyle = '#1b1b1d'
      ctx.lineWidth = 1
      ctx.strokeRect(x + 1.5, y + 1.5, T - 3, T - 3)
      ctx.fillStyle = '#1b1b1d'
      ctx.beginPath() // four-pointed star
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 - Math.PI / 2
        const r = k % 2 === 0 ? T * 0.42 : T * 0.15
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      }
      ctx.closePath()
      ctx.fill()
      ctx.beginPath()
      ctx.arc(cx, cy, T * 0.1, 0, Math.PI * 2)
      ctx.fillStyle = '#f2f0ec'
      ctx.fill()
      // corner quarter-circles make the pattern read as flowers where four tiles meet
      ctx.fillStyle = '#1b1b1d'
      for (const [qx, qy] of [[x, y], [x + T, y], [x, y + T], [x + T, y + T]]) {
        ctx.beginPath()
        ctx.arc(qx, qy, T * 0.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  return c
}

/** Rectangular tiles (tw x th cm) in a running bond (offset rows) or a straight grid. */
function paintRectTiles(
  tw: number,
  th: number,
  cols: number,
  rows: number,
  base: [number, number, number],
  grout: string,
  seed: number,
  offset = 0.5,
): HTMLCanvasElement {
  const W = tw * cols
  const H = th * rows
  const [c, ctx] = makeCanvas(W, H)
  const rand = rng(seed)
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * offset * tw
    for (let i = -1; i < cols; i++) {
      const x = i * tw + shift
      const k = 1 + (rand() - 0.5) * 0.05
      ctx.fillStyle = `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`
      ctx.fillRect(x, r * th, tw, th)
      ctx.fillRect(x + W, r * th, tw, th) // wrap
      ctx.fillStyle = grout
      ctx.fillRect(x - 0.6, r * th, 1.2, th)
      ctx.fillRect(x + W - 0.6, r * th, 1.2, th)
    }
    ctx.fillStyle = grout
    ctx.fillRect(0, r * th - 0.6, W, 1.2)
  }
  speckle(ctx, W, H, 0.15, rand, 0.05)
  return c
}

/** Light porcelain with soft grey veins (marble look), 80x80 tiles. */
function paintMarble(): HTMLCanvasElement {
  const S = 160
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(23)
  ctx.fillStyle = '#f1f0ec'
  ctx.fillRect(0, 0, S, S)
  for (let v = 0; v < 14; v++) {
    let x = rand() * S
    let y = rand() * S
    const ang = rand() * Math.PI
    ctx.strokeStyle = `rgba(120,120,125,${0.08 + rand() * 0.16})`
    ctx.lineWidth = 0.5 + rand() * 1.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s2 = 0; s2 < 12; s2++) {
      x += Math.cos(ang) * 9 + (rand() - 0.5) * 7
      y += Math.sin(ang) * 9 + (rand() - 0.5) * 7
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  speckle(ctx, S, S, 0.08, rand, 0.04)
  ctx.fillStyle = 'rgba(165,165,160,0.6)'
  for (const g of [0, 80, 160]) {
    ctx.fillRect(g - 0.5, 0, 1, S)
    ctx.fillRect(0, g - 0.5, S, 1)
  }
  return c
}

/** Wood-look porcelain planks (20 x 120 cm, third-offset bond) with thin grey grout joints. */
function paintWoodPorcelain(): HTMLCanvasElement {
  const S = 240
  const PH = 20
  const PL = 120
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(303)
  for (let r = 0; r < S / PH; r++) {
    const y = r * PH
    const shift = (r % 3) * 40
    for (let x = shift - PL; x < S; x += PL) {
      const l = 64 + (rand() - 0.5) * 8
      ctx.fillStyle = `hsl(${30 + (rand() - 0.5) * 4}, ${28 + (rand() - 0.5) * 6}%, ${l}%)`
      for (const dx of [0, S]) ctx.fillRect(x + dx, y, PL, PH)
      for (let g = 0; g < 7; g++) {
        const gy = y + 1 + rand() * (PH - 2)
        ctx.strokeStyle = `rgba(80,55,30,${0.06 + rand() * 0.12})`
        ctx.lineWidth = 0.5 + rand() * 0.6
        for (const dx of [0, S]) {
          ctx.beginPath()
          ctx.moveTo(x + dx, gy)
          for (let k = 1; k <= 5; k++) ctx.lineTo(x + dx + (PL * k) / 5, gy + (rand() - 0.5) * 1.4)
          ctx.stroke()
        }
      }
      ctx.fillStyle = 'rgba(150,145,138,0.9)'
      for (const dx of [0, S]) ctx.fillRect(x + dx - 0.6, y, 1.2, PH)
    }
    ctx.fillStyle = 'rgba(150,145,138,0.9)'
    ctx.fillRect(0, y - 0.6, S, 1.2)
  }
  return c
}

/** Terrazzo: pale base with scattered stone chips, 40 x 40 tiles. */
function paintTerrazzo(): HTMLCanvasElement {
  const S = 120
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(31)
  ctx.fillStyle = '#e7e2d9'
  ctx.fillRect(0, 0, S, S)
  const chips = ['#9b9489', '#c9b9a0', '#6f6a62', '#d9cfc0', '#b48f73', '#8e9aa0']
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)]
    const x = rand() * S
    const y = rand() * S
    const r = 0.4 + rand() * (rand() < 0.1 ? 2.6 : 1.1)
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      ctx.beginPath()
      ctx.ellipse(x + dx, y + dy, r, r * (0.5 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.fillStyle = 'rgba(160,152,140,0.55)'
  for (const g of [0, 40, 80, 120]) {
    ctx.fillRect(g - 0.5, 0, 1, S)
    ctx.fillRect(0, g - 0.5, S, 1)
  }
  return c
}

/** 90-degree herringbone oak (10 x 40 cm blocks); the pattern repeats every 80 cm. */
function paintHerringbone(): HTMLCanvasElement {
  const Wd = 10
  const L = 40
  const S = 2 * L
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(404)
  const block = (x: number, y: number, w: number, h: number) => {
    const l = 60 + (rand() - 0.5) * 10
    ctx.fillStyle = `hsl(${32 + (rand() - 0.5) * 5}, ${50 + (rand() - 0.5) * 6}%, ${l}%)`
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = 'rgba(40,25,10,0.45)'
    ctx.lineWidth = 0.8
    ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8)
    for (let g = 0; g < 3; g++) {
      ctx.strokeStyle = `rgba(70,40,15,${0.06 + rand() * 0.1})`
      ctx.beginPath()
      if (w > h) {
        const gy = y + 1 + rand() * (h - 2)
        ctx.moveTo(x, gy)
        ctx.lineTo(x + w, gy + (rand() - 0.5) * 1.2)
      } else {
        const gx = x + 1 + rand() * (w - 2)
        ctx.moveTo(gx, y)
        ctx.lineTo(gx + (rand() - 0.5) * 1.2, y + h)
      }
      ctx.stroke()
    }
  }
  // lattice: stairs step (W, W); neighbouring stairs are (L, -L) apart -> an exact 2L x 2L repeat
  for (let m = -4; m <= 4; m++)
    for (let k = -12; k <= 12; k++) {
      const ox = k * Wd + m * L
      const oy = k * Wd - m * L
      if (ox > S || oy > S || ox + L < 0 || oy + L + Wd < 0) continue
      block(ox, oy, L, Wd) // horizontal
      block(ox, oy + Wd, Wd, L) // vertical
    }
  return c
}

function paintConcrete(): HTMLCanvasElement {
  const S = 256
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(7)
  ctx.fillStyle = '#b8b8b4'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < 40; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = 25 + rand() * 60
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
      const dark = rand() < 0.5
      g.addColorStop(0, dark ? 'rgba(60,60,58,0.07)' : 'rgba(255,255,255,0.08)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, S, S)
    }
  }
  speckle(ctx, S, S, 0.25, rand, 0.1)
  return c
}

function paintCarpet(): HTMLCanvasElement {
  const S = 128
  const [c, ctx] = makeCanvas(S, S)
  const rand = rng(11)
  ctx.fillStyle = '#8d939b'
  ctx.fillRect(0, 0, S, S)
  speckle(ctx, S, S, 0.9, rand, 0.22)
  return c
}

const tileCache = new Map<FloorMaterialId, HTMLCanvasElement>()

/** Repeating pattern tile, 1 px = 1 cm. */
export function patternTile(id: FloorMaterialId): HTMLCanvasElement {
  let t = tileCache.get(id)
  if (!t) {
    switch (id) {
      case 'oak': t = paintPlanks(33, 52, 62, 101); break
      case 'walnut': t = paintPlanks(22, 36, 29, 202); break
      case 'tile_white': t = paintTiles(60, 2, [236, 238, 241], 'rgba(150,155,162,0.75)', 5); break
      case 'tile_beige': t = paintTiles(45, 2, [218, 203, 180], 'rgba(150,135,110,0.75)', 9); break
      case 'tile_greige': t = paintTiles(80, 2, [200, 197, 190], 'rgba(130,128,122,0.7)', 13); break
      case 'moroccan': t = paintMoroccan(); break
      case 'herringbone': t = paintHerringbone(); break
      case 'porcelain_gray': t = paintRectTiles(120, 60, 2, 4, [176, 176, 173], 'rgba(120,120,118,0.7)', 13); break
      case 'marble': t = paintMarble(); break
      case 'wood_porcelain': t = paintWoodPorcelain(); break
      case 'terrazzo': t = paintTerrazzo(); break
      case 'concrete': t = paintConcrete(); break
      default: t = paintCarpet()
    }
    tileCache.set(id, t)
  }
  return t
}

const swatchCache = new Map<FloorMaterialId, string>()
/** Small square preview (data URL) for pickers. */
export function swatchUrl(id: FloorMaterialId, size = 64): string {
  let u = swatchCache.get(id)
  if (!u) {
    const [c, ctx] = makeCanvas(size, size)
    const tile = patternTile(id)
    const pat = ctx.createPattern(tile, 'repeat')!
    ctx.scale(size / 120, size / 120) // show ~1.2 m of floor
    ctx.fillStyle = pat
    ctx.fillRect(0, 0, 120, 120)
    u = c.toDataURL('image/png')
    swatchCache.set(id, u)
  }
  return u
}
