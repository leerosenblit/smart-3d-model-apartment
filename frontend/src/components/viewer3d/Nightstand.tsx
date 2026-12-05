import { useMemo } from 'react'
import * as THREE from 'three'
import type { PaintSettings } from '../../types'
import { HARDWARE_FINISHES, NIGHTSTAND_DEFAULT_PAINT } from '../../utils/customModels'
import { cmToM } from '../../utils/units'
import { grainTexture, NATURAL_OAK } from './woodGrain'

// Reference size of the model (m); the placed item's real size scales it. The pulls count in the depth.
const W = 0.41
const D = 0.41
const H = 0.48
const LIP = 0.02 // how far the pulls stand proud of the drawer fronts
const DC = D - LIP // carcass depth
const ZC = -LIP / 2 // carcass centre, so carcass + pulls are centred on z = 0
const T = 0.018 // board thickness
const KICK = 0.036
const GAP = 0.004

interface Props {
  widthCm: number
  depthCm: number
  heightCm: number
  paint?: PaintSettings
}

/**
 * Compact 2-drawer nightstand (41 x 41 x 48 cm): light natural oak laminate frame (flat top, side panels, a bottom shelf
 * over a recessed kick rail) holding two stacked matte white flat drawer fronts, each with a slim angled metal lip pull
 * centred on its top edge. The frame repaints live with the wood grain kept visible (e.g. the bed's walnut); the drawer
 * fronts have their own colour (white unless picked); the pulls take the hardware finish. Origin = bottom-centre on the floor, front = +z.
 */
export function Nightstand({ widthCm, depthCm, heightCm, paint: given }: Props) {
  const paint: PaintSettings = { ...NIGHTSTAND_DEFAULT_PAINT, ...given }
  const oakMap = useMemo(() => grainTexture(NATURAL_OAK), [])
  const grayMap = useMemo(() => grainTexture(), [])
  const oak = useMemo(() => new THREE.MeshStandardMaterial({ map: oakMap, roughness: 0.55, metalness: 0 }), [oakMap])
  const paintMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: grayMap, color: paint.color ?? '#ffffff', roughness: 0.6, metalness: 0 }),
    [grayMap, paint.color],
  )
  // painted drawer fronts keep a faint grain, so a wood tone (walnut, oak) still reads as wood
  const frontPaint = useMemo(
    () => new THREE.MeshStandardMaterial({ map: grayMap, color: paint.frontColor ?? '#ffffff', roughness: 0.58, metalness: 0 }),
    [grayMap, paint.frontColor],
  )
  const white = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3f3f1', roughness: 0.7, metalness: 0 }), [])
  const inside = useMemo(() => new THREE.MeshStandardMaterial({ color: '#463f3a', roughness: 0.9 }), [])
  const hw = HARDWARE_FINISHES[paint.hardware] ?? HARDWARE_FINISHES.white
  const pullMat = useMemo(() => new THREE.MeshStandardMaterial({ color: hw.color, metalness: hw.metalness, roughness: hw.roughness }), [hw])
  const painted = paint.color !== null
  const frame = painted ? paintMat : oak
  const fronts = paint.frontColor ? frontPaint : white

  const sx = cmToM(widthCm) / W
  const sy = cmToM(heightCm) / H
  const sz = cmToM(depthCm) / D

  const zone0 = KICK + T
  const zone1 = H - T
  const dh = (zone1 - zone0 - 3 * GAP) / 2
  const front = ZC + DC / 2 // drawer-front face

  return (
    <group scale={[sx, sy, sz]}>
      {/* top */}
      <mesh position={[0, H - T / 2, ZC]} castShadow receiveShadow material={frame}>
        <boxGeometry args={[W, T, DC]} />
      </mesh>
      {/* side panels */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W / 2 - T / 2), (H - T) / 2, ZC]} castShadow receiveShadow material={frame}>
          <boxGeometry args={[T, H - T, DC]} />
        </mesh>
      ))}
      {/* back */}
      <mesh position={[0, (H - T) / 2, ZC - DC / 2 + 0.004]} receiveShadow material={frame}>
        <boxGeometry args={[W - 2 * T, H - T, 0.008]} />
      </mesh>
      {/* recessed kick rail and the bottom shelf above it */}
      <mesh position={[0, KICK / 2, front - 0.012 - T / 2]} receiveShadow material={frame}>
        <boxGeometry args={[W - 2 * T, KICK, T]} />
      </mesh>
      <mesh position={[0, KICK + T / 2, ZC]} castShadow receiveShadow material={frame}>
        <boxGeometry args={[W - 2 * T, T, DC - 0.01]} />
      </mesh>
      {/* dark interior, seen through the gaps between the drawers */}
      <mesh position={[0, (zone0 + zone1) / 2, front - 0.03]} material={inside}>
        <boxGeometry args={[W - 2 * T, zone1 - zone0, 0.006]} />
      </mesh>
      {/* two drawers: flat fronts with an angled lip pull on the top edge */}
      {[0, 1].map((k) => {
        const y0 = zone0 + GAP + k * (dh + GAP)
        return (
          <group key={k}>
            <mesh position={[0, y0 + dh / 2, front - T / 2]} castShadow receiveShadow material={fronts}>
              <boxGeometry args={[W - 2 * T - 2 * GAP, dh, T]} />
            </mesh>
            <mesh position={[0, y0 + dh - 0.008, front + 0.001]} material={pullMat}>
              <boxGeometry args={[0.1, 0.012, 0.004]} />
            </mesh>
            <group position={[0, y0 + dh - 0.004, front - 0.002]} rotation={[(28 * Math.PI) / 180, 0, 0]}>
              <mesh position={[0, 0, 0.012]} castShadow material={pullMat}>
                <boxGeometry args={[0.1, 0.0035, 0.024]} />
              </mesh>
            </group>
          </group>
        )
      })}
    </group>
  )
}
