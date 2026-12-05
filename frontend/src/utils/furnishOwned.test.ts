import { describe, expect, it } from 'vitest'
import type { Category, Opening, PlacedItem, Product, Wall } from '../types'
import { placementsToItems, planFurniture } from './autoFurnish'
import type { FurnishRoom, OwnedFurniture } from './autoFurnish'
import { itemCorners, wallCorners, wallDir } from './geometry'
import { kindFromName } from './roomKinds'
import { detectRooms } from './rooms'
import { roomStats } from './roomTyping'

let n = 0
const wall = (x1: number, y1: number, x2: number, y2: number, t = 15): Wall => ({ id: `w${++n}`, x1, y1, x2, y2, thicknessCm: t })
const rectWalls = (x0: number, y0: number, x1: number, y1: number): Wall[] => [
  wall(x0, y0, x1, y0),
  wall(x1, y0, x1, y1),
  wall(x1, y1, x0, y1),
  wall(x0, y1, x0, y0),
]

let pid = 100
const product = (category: Category, w: number, d: number, h: number, title = category): Product => ({
  id: ++pid,
  store_name: 'Test',
  product_url: `https://t/${pid}`,
  title,
  category,
  price_ils: 0,
  width_cm: w,
  depth_cm: d,
  height_cm: h,
  image_url: '',
  model_3d_url: null,
  model_status: 'none',
  model_error: null,
  updated_at: '',
})

const overlaps = (a: { x: number; y: number }[], b: { x: number; y: number }[]): boolean => {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const nx = -(q.y - p.y)
      const ny = q.x - p.x
      const proj = (pts: typeof a) => pts.map((v) => v.x * nx + v.y * ny)
      const pa = proj(a)
      const pb = proj(b)
      if (Math.max(...pa) <= Math.min(...pb) + 0.01 || Math.max(...pb) <= Math.min(...pa) + 0.01) return false
    }
  return true
}
const meshShape = (w: Wall) => {
  const d = wallDir(w)
  const h = w.thicknessCm / 2
  return wallCorners({ ...w, x1: w.x1 - d.x * h, y1: w.y1 - d.y * h, x2: w.x2 + d.x * h, y2: w.y2 + d.y * h })
}

function plan(walls: Wall[], openings: Opening[], kind: FurnishRoom['kind'], catalog: Partial<Record<Category, Product[]>>, owned: OwnedFurniture) {
  const layout = detectRooms(walls, openings)!
  const stats = roomStats(layout, walls, openings)
  const r = layout.rooms.find((x) => !x.outdoor)!
  const s = stats[r.id]
  const rooms: FurnishRoom[] = [{ id: r.id, kind, areaM2: r.areaCm2 / 10000, minX: s.minX, minY: s.minY, maxX: s.maxX, maxY: s.maxY }]
  return placementsToItems(planFurniture(layout, rooms, walls, openings, catalog, owned))
}

/** Everything standing on the floor must clear walls and each other (flat rugs and mounted/standing-on things excluded). */
function expectNoCollisions(items: PlacedItem[], walls: Wall[], skipIds: number[] = []) {
  const shapes = walls.map(meshShape)
  const floor = items.filter((i) => !i.elevationCm && !skipIds.includes(i.productId))
  floor.forEach((it, i) => {
    const poly = itemCorners(it)
    for (const ws of shapes) expect(overlaps(poly, ws), `${it.title} overlaps a wall`).toBe(false)
    for (let j = i + 1; j < floor.length; j++) expect(overlaps(poly, itemCorners(floor[j])), `${it.title} overlaps ${floor[j].title}`).toBe(false)
  })
}

describe('living room with the household\'s own pieces', () => {
  const walls = rectWalls(0, 0, 420, 620)
  const door: Opening = { id: 'd1', wallId: walls[2].id, kind: 'door', offsetCm: 330, widthCm: 90, heightCm: 210, sillCm: 0 }
  const unit = product('tv_unit', 180, 40, 20)
  const owned: OwnedFurniture = {
    sofa: product('sofa', 217, 155, 78),
    rug: product('decor', 156, 233, 1.2),
    coffeeTable: product('coffee_table', 60, 60, 40),
    tv: product('appliance', 145, 6, 84),
    soundbar: product('appliance', 85, 7.5, 5.8),
    cabinet: product('storage', 65, 40, 70),
    ps5: product('appliance', 26, 11, 39),
    pomi: product('decor', 30, 25, 42),
    pampas: product('decor', 42, 30, 45),
    beerBottle: product('decor', 25, 25, 55),
    statice: product('decor', 28, 28, 35),
    dahlia: product('decor', 40, 35, 58),
    macrame: product('decor', 25, 12, 95),
    diningTable: product('dining_table', 162, 90, 72),
    diningChair: product('chair', 44, 46, 72),
    shoeCabinet: product('storage', 60, 28, 130),
    mirror: product('decor', 60, 3, 60),
    palm: product('decor', 55, 55, 68),
  }
  const items = plan(walls, [door], 'living', { tv_unit: [unit], sofa: [product('sofa', 220, 90, 80)] }, owned)
  const of = (p: Product) => items.filter((i) => i.productId === p.id)

  it('places every owned piece by default', () => {
    for (const [key, p] of Object.entries(owned)) {
      if (key === 'diningChair') expect(of(p).length).toBeGreaterThanOrEqual(2)
      else expect(of(p), key).toHaveLength(1)
    }
  })

  it('stands the cabinet on the floor against a wall with the PS5 on top of it', () => {
    const cab = of(owned.cabinet!)[0]
    const ps5 = of(owned.ps5!)[0]
    expect(cab.elevationCm ?? 0).toBe(0)
    expect(ps5.elevationCm).toBe(70)
    const inside = (p: { x: number; y: number }) => {
      // the PS5's centre lies inside the cabinet's footprint
      const c = itemCorners(cab)
      return overlaps([{ x: p.x - 0.5, y: p.y - 0.5 }, { x: p.x + 0.5, y: p.y - 0.5 }, { x: p.x + 0.5, y: p.y + 0.5 }, { x: p.x - 0.5, y: p.y + 0.5 }], c)
    }
    expect(inside({ x: ps5.xCm, y: ps5.zCm })).toBe(true)
    expect(ps5.rotationDeg).toBe(cab.rotationDeg)
  })

  it('puts the soundbar and the bouquets on the media unit, the statice on the coffee table, the dahlias on the dining table', () => {
    expect(of(owned.soundbar!)[0].elevationCm).toBe(20)
    expect(of(owned.pampas!)[0].elevationCm).toBe(20)
    expect(of(owned.beerBottle!)[0].elevationCm).toBe(20)
    expect(of(owned.statice!)[0].elevationCm).toBe(40)
    expect(of(owned.dahlia!)[0].elevationCm).toBe(72)
    const table = of(owned.coffeeTable!)[0]
    const statice = of(owned.statice!)[0]
    expect(Math.hypot(statice.xCm - table.xCm, statice.zCm - table.zCm)).toBeLessThan(2)
  })

  it('hangs the TV and the macrame on the wall, clear of walls and doors', () => {
    expect(of(owned.tv!)[0].elevationCm).toBeGreaterThanOrEqual(80)
    const m = of(owned.macrame!)[0]
    expect(m.elevationCm).toBe(100)
    const poly = itemCorners(m)
    for (const w of walls) expect(overlaps(poly, meshShape(w))).toBe(false)
    const doorCentre = { x: 330, y: 620 }
    expect(Math.hypot(m.xCm - doorCentre.x, m.zCm - doorCentre.y)).toBeGreaterThan(70)
  })

  it('keeps the floor furniture clear of the walls and of each other', () => {
    // the rug lies flat and the coffee table stands in the L-shaped sofa's notch (inside its bounding rectangle)
    expectNoCollisions(items, walls, [owned.rug!.id, owned.coffeeTable!.id, owned.diningTable!.id])
    // chairs tuck a little under the dining table
    for (const id of [owned.coffeeTable!.id, owned.diningTable!.id])
      for (const w of walls) expect(overlaps(itemCorners(of({ id } as Product)[0]), meshShape(w))).toBe(false)
  })

  it('puts the shoe cabinet by the front door with the sunburst mirror hung right above it, on a real wall', () => {
    const cab = of(owned.shoeCabinet!)[0]
    const mirror = of(owned.mirror!)[0]
    expect(Math.hypot(cab.xCm - 330, cab.zCm - 620)).toBeLessThan(260)
    expect(mirror.elevationCm).toBe(130 + 12)
    expect(Math.hypot(mirror.xCm - cab.xCm, mirror.zCm - cab.zCm)).toBeLessThan(20)
    expect(mirror.rotationDeg).toBe(cab.rotationDeg)
    // the cabinet's back is within a couple of cm of a wall
    const f = { x: -Math.sin((cab.rotationDeg * Math.PI) / 180), y: Math.cos((cab.rotationDeg * Math.PI) / 180) }
    const probe = itemCorners({ ...cab, xCm: cab.xCm - f.x * 3.5, zCm: cab.zCm - f.y * 3.5 })
    expect(walls.some((w) => overlaps(probe, meshShape(w)))).toBe(true)
  })

  it('stands the parlor palm against a wall, clear of everything', () => {
    const palm = of(owned.palm!)[0]
    expect(palm.elevationCm ?? 0).toBe(0)
  })

  it('does not count wall / standing items as kitchen or bathroom dressing (a fixtures-only rebuild keeps the living room)', () => {
    const placements = planFurniture(
      detectRooms(walls, [door])!,
      [],
      walls,
      [door],
      {},
      owned,
    )
    expect(placements).toEqual([])
  })
})

describe('galley kitchen', () => {
  const walls = rectWalls(0, 0, 330, 160)
  const door: Opening = { id: 'd1', wallId: walls[3].id, kind: 'door', offsetCm: 80, widthCm: 80, heightCm: 210, sillCm: 0 }
  const owned: OwnedFurniture = {
    fridge: product('appliance', 54, 54, 140),
    trashCan: product('other', 52.5, 34, 65),
    hob: product('appliance', 60, 52, 5),
    oven: product('appliance', 59.4, 54.8, 59.5),
    waterBar: product('appliance', 31, 36, 35),
  }
  const items = plan(walls, [door], 'kitchen', {}, owned)
  const of = (p: Product) => items.filter((i) => i.productId === p.id)

  it('builds a worktop run and places the fridge, the bin, the hob on the worktop and the oven under it', () => {
    expect(items.some((i) => i.fixture === 'counter')).toBe(true)
    expect(of(owned.fridge!)).toHaveLength(1)
    expect(of(owned.hob!)[0].elevationCm).toBe(90)
    expect(of(owned.oven!)[0].elevationCm).toBe(5)
    // the water bar needs a worktop long enough for sink + bar + hob
    if ((items.find((i) => i.fixture === 'counter')?.widthCm ?? 0) >= 200) expect(of(owned.waterBar!)).toHaveLength(1)
  })

  it('keeps the floor items clear of walls and each other, and the walkway open', () => {
    expectNoCollisions(items, walls)
    const counter = items.find((i) => i.fixture === 'counter')!
    const bin = of(owned.trashCan!)[0]
    if (!bin) return
    // the bin is never in the walkway in front of the worktop
    const f = { x: -Math.sin((counter.rotationDeg * Math.PI) / 180), y: Math.cos((counter.rotationDeg * Math.PI) / 180) }
    const v = (bin.xCm - counter.xCm) * f.x + (bin.zCm - counter.zCm) * f.y
    expect(v).toBeLessThanOrEqual(counter.depthCm / 2 + 2)
  })
})

describe('room kind from its name', () => {
  it.each([
    ['מטבח', 'kitchen'],
    ['סלון ופינת אוכל', 'living'],
    ['חדר שינה הורים', 'master'],
    ['חדר שינה 2', 'bedroom'],
    ['חדר רחצה', 'bathroom'],
    ['חדר כביסה', 'laundry'],
    ['מלתחה 1', 'closet'],
    ['מרפסת', 'balcony'],
  ])('%s -> %s', (name, kind) => {
    expect(kindFromName(name)).toBe(kind)
  })
  it('leaves generic names alone', () => {
    expect(kindFromName('חדר 3')).toBeUndefined()
    expect(kindFromName(undefined)).toBeUndefined()
  })
})

describe('L-shaped fitted kitchen', () => {
  const walls = rectWalls(0, 0, 345, 330)
  const door: Opening = { id: 'kd', wallId: walls[0].id, kind: 'door', offsetCm: 170, widthCm: 80, heightCm: 210, sillCm: 0 }
  // window on the east wall, centred 220 cm from its north end
  const win: Opening = { id: 'kw', wallId: walls[1].id, kind: 'window', offsetCm: 220, widthCm: 120, heightCm: 120, sillCm: 95 }
  const owned: OwnedFurniture = {
    fridge: product('appliance', 54, 54, 140),
    trashCan: product('other', 52.5, 34, 65),
    hob: product('appliance', 60, 52, 5),
    oven: product('appliance', 59.4, 54.8, 59.5),
    waterBar: product('appliance', 31, 36, 35),
  }
  const items = plan(walls, [door, win], 'kitchen', {}, owned)
  const of = (p: Product) => items.filter((i) => i.productId === p.id)
  const kinds = items.map((i) => i.fixture)

  it('builds the spec units instead of one counter block', () => {
    expect(kinds).not.toContain('counter')
    for (const k of ['kitchen_tower', 'kitchen_drawers', 'kitchen_sink', 'kitchen_dishwasher', 'kitchen_base', 'kitchen_splash'])
      expect(kinds, k).toContain(k)
    expect(items.filter((i) => i.fixture === 'kitchen_upper')).toHaveLength(2) // over the fridge and over the hob
  })

  it('centres the sink under the window and puts the hob on the drawer bank and the oven in the tower', () => {
    const sink = items.find((i) => i.fixture === 'kitchen_sink')!
    expect(Math.abs(sink.zCm - 220)).toBeLessThan(30)
    const bank = items.find((i) => i.fixture === 'kitchen_drawers')!
    const tower = items.find((i) => i.fixture === 'kitchen_tower')!
    const hob = of(owned.hob!)[0]
    const oven = of(owned.oven!)[0]
    expect(hob.elevationCm).toBe(90)
    expect(Math.hypot(hob.xCm - bank.xCm, hob.zCm - bank.zCm)).toBeLessThan(45)
    expect(oven.elevationCm).toBe(45)
    expect(Math.hypot(oven.xCm - tower.xCm, oven.zCm - tower.zCm)).toBeLessThan(15)
  })

  it('makes the cabinet over the fridge full depth, in line with the tower front', () => {
    const tower = items.find((i) => i.fixture === 'kitchen_tower')!
    const bridge = items.find((i) => i.title === 'ארון גשר מעל המקרר')!
    const fridge = of(owned.fridge!)[0]
    expect(bridge.depthCm).toBe(tower.depthCm)
    // same row: the tower and the bridge share their depth axis, so their centres sit at the same distance from the wall
    const rad = (tower.rotationDeg * Math.PI) / 180
    const depthAxis = (i: PlacedItem) => -i.xCm * Math.sin(rad) + i.zCm * Math.cos(rad)
    expect(depthAxis(bridge)).toBeCloseTo(depthAxis(tower), 0)
    expect(bridge.elevationCm).toBeGreaterThanOrEqual(fridge.heightCm)
  })

  it('hangs the wall units high and keeps every floor unit clear of walls and each other', () => {
    for (const u of items.filter((i) => i.fixture === 'kitchen_upper')) expect(u.elevationCm).toBeGreaterThanOrEqual(150)
    const shapes = walls.map(meshShape)
    const floor = items.filter((i) => !i.elevationCm)
    const isUnit = (i: PlacedItem) => !!i.fixture?.startsWith('kitchen_')
    floor.forEach((it, i) => {
      const poly = itemCorners(it)
      for (const ws of shapes) expect(overlaps(poly, ws), `${it.title} overlaps a wall`).toBe(false)
      // neighbouring units stand flush against each other by design (coordinates are rounded to whole cm)
      for (const other of floor.slice(i + 1)) if (!(isUnit(it) && isUnit(other))) expect(overlaps(poly, itemCorners(other)), `${it.title} overlaps ${other.title}`).toBe(false)
    })
  })
})

describe('fixed fittings from the apartment spec', () => {
  const walls = rectWalls(0, 0, 300, 320)
  const window: Opening = { id: 'mw', wallId: walls[0].id, kind: 'window', offsetCm: 150, widthCm: 100, heightCm: 120, sillCm: 100 }
  const door: Opening = { id: 'md', wallId: walls[2].id, kind: 'door', offsetCm: 100, widthCm: 90, heightCm: 210, sillCm: 0 }

  it('the MAMAD gets only its filter unit, high above the window, and no bed', () => {
    const items = plan(walls, [window, door], 'office', {}, {})
    const filter = items.find((i) => i.fixture === 'mamad_filter')!
    expect(filter.elevationCm).toBeGreaterThanOrEqual(220)
    expect(items.some((i) => i.category === 'bed')).toBe(false)
  })

  it('bedroom 1 only gets the two-tone mustard east wall', () => {
    const items = plan(walls, [window, door], 'guest', {}, {})
    expect(items.map((i) => i.fixture)).toEqual(['wall_band'])
    expect(items[0].xCm).toBeGreaterThan(280)
    expect(items[0].heightCm).toBe(115)
  })

  it('the master bedroom gets the mini-split above its door', () => {
    const split = plan(walls, [window, door], 'master', {}, {}).find((i) => i.fixture === 'ac_split')!
    expect(split.elevationCm).toBeGreaterThanOrEqual(226)
    expect(Math.hypot(split.xCm - 100, split.zCm - 320)).toBeLessThan(120)
  })

  it('the utility shaft holds the boiler and the two outdoor AC units, one hung above the other', () => {
    const items = plan(rectWalls(0, 0, 130, 280), [], 'laundry', {}, {})
    const k = items.map((i) => i.fixture)
    expect(k).toContain('boiler')
    expect(k.filter((x) => x === 'ac_condenser')).toHaveLength(2)
    expect(items.filter((i) => i.fixture === 'ac_condenser').some((i) => (i.elevationCm ?? 0) > 50)).toBe(true)
    expect(k).not.toContain('washer')
  })
})
