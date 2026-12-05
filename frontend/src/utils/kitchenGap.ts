import type { PlacedItem } from '../types'

/** How close (cm, centre to centre) an appliance has to come before it drops into a free space under the worktop. */
export const GAP_REACH_CM = 45

/**
 * Where an appliance goes when it is dropped or dragged near the free space a deleted kitchen module left under the
 * worktop (a `kitchen_gap`): centred in it, turned like the run, front flush with the cabinet fronts. Null when the
 * item is not an appliance, does not fit under the worktop, or no free space is close enough.
 */
export function fitIntoKitchenGap(
  item: Pick<PlacedItem, 'id' | 'category' | 'fixture' | 'xCm' | 'zCm' | 'widthCm' | 'depthCm' | 'heightCm'>,
  items: PlacedItem[],
  reach = GAP_REACH_CM,
): { xCm: number; zCm: number; rotationDeg: number; elevationCm: 0 } | null {
  if (item.fixture || item.category !== 'appliance') return null
  let best: { gap: PlacedItem; d: number } | null = null
  for (const gap of items) {
    if (gap.fixture !== 'kitchen_gap') continue
    // must fit: as wide as the space (a little slack), below the 4 cm worktop, not much deeper than the run
    if (item.widthCm > gap.widthCm + 2 || item.heightCm > gap.heightCm - 3 || item.depthCm > gap.depthCm + 10) continue
    const d = Math.hypot(item.xCm - gap.xCm, item.zCm - gap.zCm)
    if (d > Math.max(reach, gap.widthCm / 2)) continue
    // a space that already holds another appliance is taken
    const taken = items.some(
      (o) => o.id !== item.id && !o.fixture && o.category === 'appliance' && Math.hypot(o.xCm - gap.xCm, o.zCm - gap.zCm) < gap.widthCm / 2,
    )
    if (taken) continue
    if (!best || d < best.d) best = { gap, d }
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
    elevationCm: 0,
  }
}
