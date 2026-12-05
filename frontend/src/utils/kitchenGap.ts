import type { FixtureKind, PlacedItem } from '../types'

/** How close (cm, centre to centre) an appliance has to come before it drops into a free space under the worktop. */
export const GAP_REACH_CM = 45

/**
 * Oven niches (cm above the floor, clear height): a built-in oven is about 60 cm tall and sits on the niche floor.
 * `kitchen_oven`: under the worktop, above the 10 cm plinth and a 2 cm bottom panel, a 14 cm rail above it.
 * `kitchen_tower`: above its 35 cm drawer, as the tower mesh draws it.
 */
export const OVEN_NICHE: Partial<Record<FixtureKind, { bottom: number; height: number }>> = {
  kitchen_oven: { bottom: 12, height: 60 },
  kitchen_tower: { bottom: 45, height: 62 },
}

/** Where an appliance goes in a given space, or null if it does not fit there. */
function slot(item: Pick<PlacedItem, 'widthCm' | 'depthCm' | 'heightCm'>, space: PlacedItem): { elevationCm: number } | null {
  if (item.widthCm > space.widthCm + 2 || item.depthCm > space.depthCm + 10) return null
  if (space.fixture === 'kitchen_gap') return item.heightCm > space.heightCm - 3 ? null : { elevationCm: 0 }
  const niche = space.fixture ? OVEN_NICHE[space.fixture] : undefined
  if (!niche || item.heightCm > niche.height + 1) return null
  return { elevationCm: niche.bottom }
}

/**
 * Where an appliance goes when it is dropped or dragged near the free space a deleted kitchen module left under the
 * worktop (a `kitchen_gap`, on the floor) or an oven niche (`kitchen_oven` housing or the oven tower, on the niche
 * floor): centred in it, turned like the run, front flush with the cabinet fronts. Null when the item is not an
 * appliance, does not fit, or no space is close enough.
 */
export function fitIntoKitchenGap(
  item: Pick<PlacedItem, 'id' | 'category' | 'fixture' | 'xCm' | 'zCm' | 'widthCm' | 'depthCm' | 'heightCm'>,
  items: PlacedItem[],
  reach = GAP_REACH_CM,
): { xCm: number; zCm: number; rotationDeg: number; elevationCm: number } | null {
  if (item.fixture || item.category !== 'appliance') return null
  let best: { gap: PlacedItem; d: number; elevationCm: number } | null = null
  for (const gap of items) {
    if (gap.fixture !== 'kitchen_gap' && !(gap.fixture && OVEN_NICHE[gap.fixture])) continue
    // must fit: as wide as the space (a little slack), lower than the space, not much deeper than the run
    const s = slot(item, gap)
    if (!s) continue
    const d = Math.hypot(item.xCm - gap.xCm, item.zCm - gap.zCm)
    if (d > Math.max(reach, gap.widthCm / 2)) continue
    // a space that already holds another appliance is taken (a hob standing on the worktop above it does not count)
    const top = gap.fixture === 'kitchen_gap' ? gap.heightCm - 4 : OVEN_NICHE[gap.fixture!]!.bottom + OVEN_NICHE[gap.fixture!]!.height
    const taken = items.some(
      (o) =>
        o.id !== item.id &&
        !o.fixture &&
        o.category === 'appliance' &&
        (o.elevationCm ?? 0) < top &&
        Math.hypot(o.xCm - gap.xCm, o.zCm - gap.zCm) < gap.widthCm / 2,
    )
    if (taken) continue
    if (!best || d < best.d) best = { gap, d, elevationCm: s.elevationCm }
  }
  if (!best) return null
  const { gap } = best
  // the item's front is local +z; on the plan that is (-sin θ, cos θ) for a clockwise rotation θ
  const th = (gap.rotationDeg * Math.PI) / 180
  const shift = (gap.depthCm - item.depthCm) / 2
  const r1 = (v: number) => Math.round(v * 10) / 10
  return {
    xCm: r1(gap.xCm - Math.sin(th) * shift),
    zCm: r1(gap.zCm + Math.cos(th) * shift),
    rotationDeg: gap.rotationDeg,
    elevationCm: best.elevationCm,
  }
}
