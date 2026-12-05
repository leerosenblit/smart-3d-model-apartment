import { useMemo } from 'react'
import * as THREE from 'three'
import type { FixtureKind, KitchenFinish } from '../../types'
import { cmToM } from '../../utils/units'
import { OVEN_NICHE } from '../../utils/kitchenGap'

// Fitted kitchen units, building services (AC, boiler, MAMAD filter), lights and wall / balcony details.
// Local frame like every placed item: origin bottom-centre on the floor (or at the elevation), back at -z, front at +z.

const WHITE = '#f3f3f1'
const CREAM = '#eee8da'
const SILVER = '#b8bdc2'
const STEEL_FAUCET = '#d3d7da' // reads as chrome without an environment map
const PLINTH = '#8c9196'
const DARK = '#25262a'
const m = cmToM

type V3 = [number, number, number]

function Box({ p, s, c, r = 0.5, mt = 0, cast = true }: { p: V3; s: V3; c: string; r?: number; mt?: number; cast?: boolean }) {
  return (
    <mesh position={p} castShadow={cast} receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={r} metalness={mt} />
    </mesh>
  )
}

const Handle = ({ x, y, z, len }: { x: number; y: number; z: number; len: number }) => (
  <Box p={[x, y, z]} s={[len, 0.012, 0.014]} c={SILVER} r={0.25} mt={0.8} cast={false} />
)

const TOP_T = 0.04
const PLINTH_H = 0.1

/** Plinth + worktop + upstand shared by every base unit (the quartz top runs continuously along neighbouring units). */
function BaseShell({ w, d, h, c, top = CREAM, plinth = PLINTH }: { w: number; d: number; h: number; c: string; top?: string; plinth?: string }) {
  const body = h - TOP_T - PLINTH_H
  return (
    <group>
      <Box p={[0, PLINTH_H / 2, -0.02]} s={[w - 0.02, PLINTH_H, d - 0.1]} c={plinth} r={0.5} mt={plinth === PLINTH ? 0.6 : 0} />
      <Box p={[0, PLINTH_H + body / 2, -0.005]} s={[w, body, d - 0.03]} c={c} r={0.6} />
      <Worktop w={w} d={d} h={h} c={top} />
    </group>
  )
}

/** Worktop slab + its 5 cm upstand. */
function Worktop({ w, d, h, c = CREAM }: { w: number; d: number; h: number; c?: string }) {
  return (
    <group>
      <Box p={[0, h - TOP_T / 2, 0.01]} s={[w + 0.002, TOP_T, d + 0.02]} c={c} r={0.3} />
      <Box p={[0, h + 0.025, -d / 2 + 0.006]} s={[w + 0.002, 0.05, 0.012]} c={c} r={0.3} cast={false} />
    </group>
  )
}

type Handles = NonNullable<KitchenFinish['handles']>

/** Brushed steel that reads as steel without an environment map (the default handle renders almost black). */
const STEEL = '#c9ced2'
const SteelBar = ({ p, s }: { p: V3; s: V3 }) => <Box p={p} s={s} c={STEEL} r={0.35} mt={0.3} cast={false} />

/** A door pull: short horizontal bar (default) or a long vertical bar by the opening edge. */
function DoorHandle({ style, x, edge, y, z, len }: { style: Handles; x: number; edge: number; y: number; z: number; len: number }) {
  if (style === 'none') return null
  if (style === 'vertical') return <SteelBar p={[edge, y, z]} s={[0.012, 0.2, 0.014]} />
  return <Handle x={x} y={y} z={z} len={len} />
}

function Doors({
  w,
  d,
  h,
  n,
  c,
  handleAtTop = true,
  handles = 'horizontal',
}: {
  w: number
  d: number
  h: number
  n: number
  c: string
  handleAtTop?: boolean
  handles?: Handles
}) {
  const body = h - TOP_T - PLINTH_H
  const dw = w / n
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const x = -w / 2 + dw * (i + 0.5)
        // pairs open from the middle; a single door opens on its right
        const edge = n === 1 ? x + dw / 2 - 0.04 : i < n / 2 ? x + dw / 2 - 0.04 : x - dw / 2 + 0.04
        const y = handles === 'vertical' ? (handleAtTop ? h - TOP_T - 0.16 : PLINTH_H + 0.16) : handleAtTop ? h - TOP_T - 0.06 : PLINTH_H + 0.06
        return (
          <group key={i}>
            <Box p={[x, PLINTH_H + body / 2, d / 2 - 0.012]} s={[dw - 0.005, body - 0.008, 0.018]} c={c} r={0.45} />
            <DoorHandle style={handles} x={x} edge={edge} y={y} z={d / 2 + 0.006} len={Math.min(0.2, dw * 0.5)} />
          </group>
        )
      })}
    </group>
  )
}

function Faucet({ x, y, z, steel = false }: { x: number; y: number; z: number; steel?: boolean }) {
  const c = steel ? STEEL_FAUCET : SILVER
  const mt = steel ? 0.35 : 0.9
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.012, 0.013, 0.24, 14]} />
        <meshStandardMaterial color={c} metalness={mt} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.25, 0.07]}>
        <boxGeometry args={[0.02, 0.02, 0.15]} />
        <meshStandardMaterial color={c} metalness={mt} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.2, 0.14]}>
        <cylinderGeometry args={[0.014, 0.014, 0.1, 12]} />
        <meshStandardMaterial color={c} metalness={mt} roughness={0.2} />
      </mesh>
    </group>
  )
}

function useCanvasTexture(key: string, size: number, paint: (ctx: CanvasRenderingContext2D) => void, repeat: [number, number]) {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    paint(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
    t.colorSpace = THREE.SRGBColorSpace
    return t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, repeat[0], repeat[1]])
}

function Splash({ w, h, large = false }: { w: number; h: number; large?: boolean }) {
  // large: glossy white 60 x 30 cm tiles, half-offset rows (one texture tile = 1.2 x 0.6 m)
  const big = useCanvasTexture('splash-large', 256, (ctx) => {
    ctx.fillStyle = '#f5f5f3'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#d4d6d8'
    ctx.lineWidth = 2
    for (let r = 0; r < 2; r++) {
      const y = r * 128
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(256, y)
      ctx.stroke()
      for (const x of r ? [64, 192] : [0, 128]) {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + 128)
        ctx.stroke()
      }
    }
  }, [w / 1.2, h / 0.6])
  // white glossy subway tiles (15 x 7.5 cm) in a brick pattern
  const tex = useCanvasTexture('subway', 256, (ctx) => {
    ctx.fillStyle = '#f7f7f6'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#cfd2d4'
    ctx.lineWidth = 2
    const rows = 8
    for (let r = 0; r < rows; r++) {
      const y = (r * 256) / rows
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(256, y)
      ctx.stroke()
      const off = r % 2 ? 64 : 0
      for (let x = off; x < 256 + 128; x += 128) {
        ctx.beginPath()
        ctx.moveTo(x % 256, y)
        ctx.lineTo(x % 256, y + 256 / rows)
        ctx.stroke()
      }
    }
  }, [w / 0.6, h / 0.6])
  return (
    <mesh position={[0, h / 2, 0]} receiveShadow>
      <boxGeometry args={[w, h, 0.012]} />
      <meshStandardMaterial map={large ? big : tex} roughness={0.15} />
    </mesh>
  )
}

/** Light grey natural-stone blocks in running bond (about 60 x 25 cm, slightly varied shades). */
function StoneCladding({ w, d, h }: { w: number; d: number; h: number }) {
  const tex = useCanvasTexture('stone-cladding', 512, (ctx) => {
    // one texture tile = 1.2 x 1.0 m: 4 rows of 25 cm, blocks 60 cm, half-offset
    const shades = ['#d9dbdc', '#cfd2d4', '#e1e2e2', '#c8cbce', '#d4d6d7']
    const rowH = 128
    let k = 0
    for (let r = 0; r < 4; r++) {
      const off = r % 2 ? 128 : 0
      for (let x = -off; x < 512; x += 256) {
        ctx.fillStyle = shades[k++ % shades.length]
        ctx.fillRect(x, r * rowH, 256, rowH)
        // faint veining
        ctx.strokeStyle = 'rgba(150,155,160,0.25)'
        ctx.lineWidth = 1
        for (let v = 0; v < 3; v++) {
          ctx.beginPath()
          ctx.moveTo(x + ((k * 37 + v * 61) % 256), r * rowH)
          ctx.lineTo(x + ((k * 53 + v * 89) % 256), r * rowH + rowH)
          ctx.stroke()
        }
        ctx.strokeStyle = '#a9adb1'
        ctx.lineWidth = 3
        ctx.strokeRect(x, r * rowH, 256, rowH)
      }
    }
  }, [w / 1.2, h / 1.0])
  return (
    <mesh position={[0, h / 2, 0]} receiveShadow castShadow>
      <boxGeometry args={[w, h, Math.max(d, 0.01)]} />
      <meshStandardMaterial map={tex} roughness={0.75} />
    </mesh>
  )
}

export type DeckVariant = 'wood' | 'grass' | 'tile' | 'grey'
export const DECK_VARIANTS: { id: DeckVariant; label: string }[] = [
  { id: 'wood', label: 'דק עץ שיטה' },
  { id: 'grass', label: 'דשא סינטטי' },
  { id: 'tile', label: 'אריחי מרפסת' },
  { id: 'grey', label: 'פורצלן אפור כהה (כמו במסירה)' },
]

function BalconyFloor({ w, d, h, variant }: { w: number; d: number; h: number; variant: DeckVariant }) {
  const tex = useCanvasTexture(`deck-${variant}`, 256, (ctx) => {
    if (variant === 'wood') {
      // 50 x 50 cm interlocking squares, each with 5 slats, alternating direction
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = (i + j) % 2 ? '#b07a45' : '#a26c3a'
          ctx.fillRect(i * 128, j * 128, 128, 128)
          ctx.strokeStyle = '#5a3a1c'
          ctx.lineWidth = 1.5
          for (let k = 1; k < 5; k++) {
            const o = (k * 128) / 5
            ctx.beginPath()
            if ((i + j) % 2) {
              ctx.moveTo(i * 128 + o, j * 128)
              ctx.lineTo(i * 128 + o, j * 128 + 128)
            } else {
              ctx.moveTo(i * 128, j * 128 + o)
              ctx.lineTo(i * 128 + 128, j * 128 + o)
            }
            ctx.stroke()
          }
          ctx.strokeStyle = '#3b2610'
          ctx.lineWidth = 2
          ctx.strokeRect(i * 128, j * 128, 128, 128)
        }
    } else if (variant === 'grass') {
      ctx.fillStyle = '#4d8a35'
      ctx.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = ['#5f9d41', '#3f7a2c', '#6aae4a', '#477f30'][i % 4]
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 4)
      }
    } else if (variant === 'grey') {
      // dark grey matt porcelain, 50 x 25 cm in straight rows (one texture tile = 1 m)
      ctx.fillStyle = '#6f7276'
      ctx.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
      }
      ctx.strokeStyle = '#4f5256'
      ctx.lineWidth = 1.5
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath()
        ctx.moveTo(0, i * 64)
        ctx.lineTo(256, i * 64)
        ctx.stroke()
      }
      for (let i = 0; i <= 2; i++) {
        ctx.beginPath()
        ctx.moveTo(i * 128, 0)
        ctx.lineTo(i * 128, 256)
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = '#d6cdbd'
      ctx.fillRect(0, 0, 256, 256)
      ctx.strokeStyle = '#a79d8a'
      ctx.lineWidth = 2
      for (let i = 0; i <= 2; i++) {
        ctx.beginPath()
        ctx.moveTo(i * 128, 0)
        ctx.lineTo(i * 128, 256)
        ctx.moveTo(0, i * 128)
        ctx.lineTo(256, i * 128)
        ctx.stroke()
      }
    }
  }, [w, d])
  // one texture tile = 1 m
  return (
    <mesh position={[0, h / 2, 0]} receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial map={tex} roughness={variant === 'grass' ? 1 : 0.7} />
    </mesh>
  )
}

interface Props {
  kind: FixtureKind
  widthCm: number
  depthCm: number
  heightCm: number
  tint?: string
  finish?: KitchenFinish
}

/** Meshes for the fixtures added with the apartment spec; returns null for kinds it does not know. */
export function ExtraFixtureMesh({ kind, widthCm, depthCm, heightCm, tint, finish }: Props) {
  const w = m(widthCm)
  const d = m(depthCm)
  const h = m(heightCm)
  const door = tint ?? WHITE
  const worktopC = finish?.worktop ?? CREAM
  // a finished kitchen gets a kick plinth in the front colour (the default is a brushed-steel plinth)
  const plinthC = finish ? door : PLINTH
  const handles: Handles = finish?.handles ?? 'horizontal'

  switch (kind) {
    case 'kitchen_base':
      return (
        <group>
          <BaseShell w={w} d={d} h={h} c={door} top={worktopC} plinth={plinthC} />
          <Doors w={w} d={d} h={h} n={w > 0.56 ? 2 : 1} c={door} handles={handles} />
        </group>
      )
    case 'kitchen_drawers': {
      const body = h - TOP_T - PLINTH_H
      const top = 0.17
      const deep = (body - top - 0.01) / 2
      const y0 = PLINTH_H
      const fronts = [
        { y: y0 + body - top / 2, hh: top - 0.006 },
        { y: y0 + deep * 1.5 + 0.004, hh: deep - 0.006 },
        { y: y0 + deep * 0.5, hh: deep - 0.006 },
      ]
      return (
        <group>
          <BaseShell w={w} d={d} h={h} c={door} top={worktopC} plinth={plinthC} />
          {fronts.map((f, i) => (
            <group key={i}>
              <Box p={[0, f.y, d / 2 - 0.012]} s={[w - 0.006, f.hh, 0.018]} c={door} r={0.45} />
              {finish?.handles ? (
                <SteelBar p={[0, f.y + f.hh / 2 - 0.035, d / 2 + 0.006]} s={[Math.min(0.3, w * 0.45), 0.012, 0.014]} />
              ) : (
                <Handle x={0} y={f.y + f.hh / 2 - 0.035} z={d / 2 + 0.006} len={Math.min(0.3, w * 0.45)} />
              )}
            </group>
          ))}
        </group>
      )
    }
    case 'kitchen_tower': {
      // bottom pull-out drawer, an open niche for the built-in oven, then two stacked doors of equal height
      const dr = 0.35
      const niche = 0.62
      const y0 = PLINTH_H
      const upperY = y0 + dr + niche
      const mid = Math.max(0.2, (h - upperY) / 2)
      // the carcass is open at the niche (sides, a section below, a section above, a dark back) so the oven placed in it
      // shows; a solid box there would hide it
      const side = 0.018
      const cd = d - 0.03 // carcass depth, front 2 cm behind the door fronts
      const cz = -0.005
      return (
        <group>
          <Box p={[0, PLINTH_H / 2, -0.02]} s={[w - 0.02, PLINTH_H, d - 0.1]} c={PLINTH} r={0.5} mt={0.6} />
          {[-1, 1].map((sx) => (
            <Box key={sx} p={[sx * (w / 2 - side / 2), (h + 0.04) / 2, cz]} s={[side, h - 0.04, cd]} c={door} r={0.6} />
          ))}
          <Box p={[0, (0.04 + y0 + dr) / 2, cz]} s={[w - 2 * side, y0 + dr - 0.04, cd]} c={door} r={0.6} />
          <Box p={[0, (upperY + h) / 2, cz]} s={[w - 2 * side, h - upperY, cd]} c={door} r={0.6} />
          <Box p={[0, y0 + dr + niche / 2, -d / 2 + 0.02]} s={[w - 2 * side, niche, 0.01]} c={DARK} r={0.8} cast={false} />
          <Box p={[0, y0 + dr / 2, d / 2 - 0.012]} s={[w - 0.006, dr - 0.006, 0.018]} c={door} r={0.45} />
          <Handle x={0} y={y0 + dr - 0.04} z={d / 2 + 0.006} len={Math.min(0.3, w * 0.5)} />
          <Box p={[0, upperY + mid / 2, d / 2 - 0.012]} s={[w - 0.006, mid - 0.006, 0.018]} c={door} r={0.45} />
          <Handle x={0} y={upperY + 0.05} z={d / 2 + 0.006} len={Math.min(0.3, w * 0.5)} />
          <Box p={[0, upperY + mid + (h - upperY - mid) / 2, d / 2 - 0.012]} s={[w - 0.006, h - upperY - mid - 0.006, 0.018]} c={door} r={0.45} />
          <Handle x={0} y={upperY + mid + 0.05} z={d / 2 + 0.006} len={Math.min(0.3, w * 0.5)} />
        </group>
      )
    }
    case 'kitchen_sink': {
      const bw = Math.min(0.56, w * 0.7)
      return (
        <group>
          <BaseShell w={w} d={d} h={h} c={door} top={worktopC} plinth={plinthC} />
          <Doors w={w} d={d} h={h} n={2} c={door} handles={handles} />
          {finish?.sink === 'steel' ? (
            <>
              {/* inset stainless bowl: brushed rim on the worktop, darker steel inside */}
              <Box p={[0, h + 0.002, 0.02]} s={[bw, 0.004, d * 0.7]} c="#c3c8cc" r={0.3} mt={0.85} cast={false} />
              <Box p={[0, h + 0.0045, 0.02]} s={[bw - 0.05, 0.002, d * 0.7 - 0.05]} c="#8d9398" r={0.35} mt={0.9} cast={false} />
            </>
          ) : (
            <>
              {/* undermount cream composite basin, sitting slightly below the worktop line */}
              <Box p={[0, h - 0.0005, 0.02]} s={[bw, 0.004, d * 0.64]} c="#ece6d6" r={0.35} cast={false} />
              <Box p={[0, h + 0.0015, 0.02]} s={[bw - 0.1, 0.002, d * 0.64 - 0.1]} c="#d9d2bf" r={0.4} cast={false} />
            </>
          )}
          <Faucet x={0} y={h} z={-d / 2 + 0.07} steel={finish?.sink === 'steel'} />
        </group>
      )
    }
    case 'kitchen_dishwasher': {
      const body = h - TOP_T - PLINTH_H
      return (
        <group>
          <Box p={[0, PLINTH_H / 2, -0.02]} s={[w - 0.02, PLINTH_H, d - 0.1]} c={PLINTH} r={0.5} mt={0.6} />
          <Box p={[0, PLINTH_H + body / 2, -0.005]} s={[w - 0.01, body, d - 0.03]} c="#b4b9be" r={0.5} mt={0.15} />
          <Box p={[0, h - TOP_T - 0.04, d / 2 - 0.005]} s={[w - 0.04, 0.07, 0.012]} c={DARK} r={0.3} cast={false} />
          <Box p={[0, PLINTH_H + body * 0.86, d / 2 + 0.01]} s={[w * 0.7, 0.012, 0.014]} c={SILVER} r={0.25} mt={0.8} cast={false} />
          <Worktop w={w} d={d} h={h} c={worktopC} />
        </group>
      )
    }
    case 'kitchen_oven': {
      // housing for a built-in oven: plinth, bottom panel, a 60 cm open niche with a dark back, a rail up to the worktop
      const n = OVEN_NICHE.kitchen_oven!
      const nb = m(n.bottom)
      const nt = m(n.bottom + n.height)
      const side = 0.018
      const cd = d - 0.03
      const cz = -0.005
      const top = h - TOP_T
      return (
        <group>
          <Box p={[0, PLINTH_H / 2, -0.02]} s={[w - 0.02, PLINTH_H, d - 0.1]} c={plinthC} r={0.5} mt={plinthC === PLINTH ? 0.6 : 0} />
          {[-1, 1].map((sx) => (
            <Box key={sx} p={[sx * (w / 2 - side / 2), (PLINTH_H + top) / 2, cz]} s={[side, top - PLINTH_H, cd]} c={door} r={0.6} />
          ))}
          <Box p={[0, (PLINTH_H + nb) / 2, cz]} s={[w - 2 * side, nb - PLINTH_H, cd]} c={door} r={0.6} />
          <Box p={[0, (nt + top) / 2, cz]} s={[w - 2 * side, top - nt, cd]} c={door} r={0.6} />
          <Box p={[0, (nt + top) / 2, d / 2 - 0.012]} s={[w - 0.006, top - nt - 0.006, 0.018]} c={door} r={0.45} />
          <Box p={[0, (nb + nt) / 2, -d / 2 + 0.02]} s={[w - 2 * side, nt - nb, 0.01]} c={DARK} r={0.8} cast={false} />
          <Worktop w={w} d={d} h={h} c={worktopC} />
        </group>
      )
    }
    case 'kitchen_gap':
      // only the worktop and its upstand: the space under it is free for an appliance
      return <Worktop w={w} d={d} h={h} c={worktopC} />
    case 'kitchen_upper':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={door} r={0.5} />
          <Box p={[0, h / 2, d / 2 + 0.001]} s={[w - 0.01, h - 0.01, 0.008]} c={door} r={0.45} />
          {handles === 'horizontal' && <Handle x={0} y={0.05} z={d / 2 + 0.01} len={Math.min(0.3, w * 0.4)} />}
          {handles === 'vertical' && <SteelBar p={[w / 2 - 0.04, 0.14, d / 2 + 0.01]} s={[0.012, 0.2, 0.014]} />}
        </group>
      )
    case 'wall_shelf':
      return (
        <group>
          <Box p={[0, 0.015, 0]} s={[w, 0.03, d]} c={WHITE} r={0.5} />
          {[-0.34, -0.12, 0.1, 0.3].map((u, i) => (
            <mesh key={i} position={[u * w, 0.03 + 0.05, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.028, 0.1, 14]} />
              <meshStandardMaterial color={['#d8cfc0', '#9fb3a6', '#c9a77c', '#ece8e0'][i]} roughness={0.7} />
            </mesh>
          ))}
        </group>
      )
    case 'kitchen_splash':
      return <Splash w={w} h={h} large={finish?.splash === 'large'} />
    case 'boiler':
      return (
        <group>
          <mesh position={[0, h * 0.46, 0]} castShadow>
            <cylinderGeometry args={[Math.min(w, d) / 2, Math.min(w, d) / 2, h * 0.92, 28]} />
            <meshStandardMaterial color="#f4f5f6" roughness={0.35} />
          </mesh>
          <mesh position={[0, h * 0.94, 0]}>
            <cylinderGeometry args={[Math.min(w, d) / 2 * 0.96, Math.min(w, d) / 2, h * 0.04, 28]} />
            <meshStandardMaterial color="#d9dcdf" roughness={0.4} />
          </mesh>
          {[-0.14, 0.14].map((u, i) => (
            <mesh key={i} position={[u * w, h * 0.96 + 0.1, 0]}>
              <cylinderGeometry args={[0.018, 0.018, h * 0.15, 10]} />
              <meshStandardMaterial color={i ? '#2b2b2e' : '#e8e8e8'} roughness={0.8} />
            </mesh>
          ))}
        </group>
      )
    case 'ac_condenser':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#e9ebed" r={0.5} />
          <mesh position={[-w * 0.18, h / 2, d / 2 + 0.002]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[Math.min(h * 0.4, w * 0.3), Math.min(h * 0.4, w * 0.3), 0.01, 28]} />
            <meshStandardMaterial color="#35383c" roughness={0.6} />
          </mesh>
          <Box p={[w * 0.32, h / 2, d / 2 + 0.002]} s={[w * 0.22, h * 0.8, 0.008]} c="#c9ccd0" r={0.5} cast={false} />
        </group>
      )
    case 'ac_split':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={WHITE} r={0.35} />
          <Box p={[0, h * 0.2, d / 2 + 0.001]} s={[w * 0.92, h * 0.22, 0.006]} c="#dcdfe2" r={0.4} cast={false} />
          <Box p={[w * 0.38, h * 0.62, d / 2 + 0.002]} s={[0.03, 0.01, 0.004]} c="#5aa4ff" r={0.3} cast={false} />
        </group>
      )
    case 'ac_grille':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={WHITE} r={0.4} />
          {Array.from({ length: 5 }, (_, i) => (
            <Box key={i} p={[0, h * (0.17 + 0.165 * i), d / 2 + 0.001]} s={[w * 0.86, h * 0.07, 0.004]} c="#cfd3d6" r={0.5} cast={false} />
          ))}
        </group>
      )
    case 'soffit':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={WHITE} r={0.7} />
          <Box p={[0, h * 0.5, d / 2 + 0.002]} s={[w * 0.82, h * 0.52, 0.006]} c="#d6d9dc" r={0.5} cast={false} />
          {Array.from({ length: 5 }, (_, i) => (
            <Box key={i} p={[0, h * (0.3 + 0.1 * i), d / 2 + 0.006]} s={[w * 0.8, 0.006, 0.006]} c={WHITE} r={0.4} cast={false} />
          ))}
        </group>
      )
    case 'mamad_filter':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={WHITE} r={0.4} />
          <mesh position={[-w * 0.2, h * 0.55, d / 2 + 0.002]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[Math.min(h, w) * 0.28, Math.min(h, w) * 0.28, 0.008, 24]} />
            <meshStandardMaterial color="#d3d7da" roughness={0.5} />
          </mesh>
          <Box p={[w * 0.32, h * 0.7, d / 2 + 0.002]} s={[0.02, 0.012, 0.004]} c="#46d36b" r={0.3} cast={false} />
        </group>
      )
    case 'pendant': {
      const bell = Math.min(h * 0.55, 0.42)
      return (
        <group>
          <mesh position={[0, bell / 2, 0]}>
            <cylinderGeometry args={[0.05, w / 2, bell, 28, 1, true]} />
            <meshStandardMaterial color={WHITE} roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, bell * 0.35, 0]}>
            <sphereGeometry args={[0.035, 14, 10]} />
            <meshBasicMaterial color="#fff4d6" />
          </mesh>
          <mesh position={[0, bell + (h - bell) / 2, 0]}>
            <cylinderGeometry args={[0.004, 0.004, h - bell, 6]} />
            <meshStandardMaterial color={DARK} roughness={0.8} />
          </mesh>
        </group>
      )
    }
    case 'ceiling_lamp':
      return (
        <mesh scale={[1, h / (w / 2), 1]} position={[0, h, 0]}>
          <sphereGeometry args={[w / 2, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshStandardMaterial color="#f7f7f2" emissive="#fff4d6" emissiveIntensity={0.25} roughness={0.5} />
        </mesh>
      )
    case 'downlight':
      return (
        <mesh position={[0, h / 2, 0]}>
          <cylinderGeometry args={[w / 2, w / 2, h, 20]} />
          <meshStandardMaterial color="#f4f4f2" emissive="#fff4d6" emissiveIntensity={0.3} roughness={0.5} />
        </mesh>
      )
    case 'intercom':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={WHITE} r={0.4} />
          <Box p={[0, h * 0.62, d / 2 + 0.001]} s={[w * 0.78, h * 0.42, 0.004]} c={DARK} r={0.2} cast={false} />
          <Box p={[0, h * 0.2, d / 2 + 0.001]} s={[w * 0.5, h * 0.12, 0.004]} c="#cfd3d6" r={0.5} cast={false} />
        </group>
      )
    case 'wall_band':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c={tint ?? '#d4a24c'} r={0.9} cast={false} />
          <Box p={[0, h + 0.004, 0]} s={[w, 0.008, d * 1.2]} c="#efe9dd" r={0.9} cast={false} />
        </group>
      )
    case 'balcony_curb':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#4b4e53" r={0.25} />
          {[0.12, 0.31, 0.47, 0.66, 0.83].map((t, i) => (
            <mesh key={i} position={[(t - 0.5) * w, h + 0.0006, (i % 2 ? 0.2 : -0.2) * d]} rotation-y={i * 0.6 - 0.8}>
              <boxGeometry args={[0.22 + i * 0.03, 0.001, 0.004]} />
              <meshStandardMaterial color="#c9ccd1" roughness={0.3} />
            </mesh>
          ))}
        </group>
      )
    case 'balcony_floor':
      return <BalconyFloor w={w} d={d} h={h} variant={(['wood', 'grass', 'tile', 'grey'] as const).find((v) => v === tint) ?? 'wood'} />
    case 'vanity': {
      // wall-hung white cabinet (two doors) with an integrated ceramic top and basin, chrome mixer, mirror above
      const carcass = Math.min(0.5, h * 0.6)
      const bottom = h - 0.03 - carcass
      const c = tint ?? WHITE
      const mw = Math.min(w * 0.75, 0.7)
      return (
        <group>
          <Box p={[0, bottom + carcass / 2, -0.01]} s={[w, carcass, d - 0.02]} c={c} r={0.4} />
          {[-1, 1].map((sx) => (
            <Box key={sx} p={[(sx * w) / 4, bottom + carcass / 2, d / 2 - 0.01]} s={[w / 2 - 0.006, carcass - 0.01, 0.016]} c={c} r={0.35} />
          ))}
          <Box p={[0, h - 0.015, 0]} s={[w + 0.01, 0.03, d + 0.01]} c="#fbfbfa" r={0.2} />
          <Box p={[0, h + 0.0005, 0.03]} s={[w * 0.66, 0.002, d * 0.6]} c="#e8ecee" r={0.15} cast={false} />
          <group position={[0, h, -d / 2 + 0.06]} scale={0.55}>
            <Faucet x={0} y={0} z={0} steel />
          </group>
          {/* rectangular frameless mirror on the wall above */}
          <Box p={[0, h + 0.2 + 0.35, -d / 2 + 0.006]} s={[mw, 0.7, 0.01]} c="#e4eef2" r={0.08} mt={0.05} cast={false} />
        </group>
      )
    }
    case 'louvre_screen': {
      // white horizontal aluminium slats between slim posts: the screen that hides the laundry / AC niche
      const n = Math.max(6, Math.round(h / 0.11))
      const posts = Math.max(2, Math.round(w / 0.9) + 1)
      return (
        <group>
          {Array.from({ length: posts }, (_, i) => (
            <Box key={`p${i}`} p={[-w / 2 + 0.02 + ((w - 0.04) * i) / (posts - 1), h / 2, 0]} s={[0.04, h, d]} c="#f1f2f3" r={0.4} />
          ))}
          {Array.from({ length: n }, (_, i) => (
            <mesh key={i} position={[0, (h * (i + 0.5)) / n, 0]} rotation-x={-0.5} castShadow>
              <boxGeometry args={[w - 0.04, 0.012, Math.min(d, 0.09)]} />
              <meshStandardMaterial color="#f6f7f8" roughness={0.35} />
            </mesh>
          ))}
        </group>
      )
    }
    case 'glass_railing': {
      // frameless glass on a low grey stone curb, slim dark cap rail
      const curb = Math.min(0.15, h * 0.15)
      return (
        <group>
          <Box p={[0, curb / 2, 0]} s={[w, curb, Math.max(d, 0.06)]} c="#8e9196" r={0.6} />
          <mesh position={[0, curb + (h - curb) / 2, 0]}>
            <boxGeometry args={[w, h - curb - 0.02, 0.012]} />
            <meshPhysicalMaterial color="#cfe7ec" transparent opacity={0.28} roughness={0.08} depthWrite={false} />
          </mesh>
          <Box p={[0, h - 0.01, 0]} s={[w, 0.02, 0.03]} c="#3a3d42" r={0.4} mt={0.3} />
        </group>
      )
    }
    case 'stone_cladding':
      return <StoneCladding w={w} d={d} h={h} />
    case 'socket':
      // white plate with the round recess of an Israeli (type H) outlet and its three pin holes
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#f7f7f5" r={0.35} cast={false} />
          <mesh position={[0, h / 2, d / 2 + 0.0005]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[Math.min(w, h) * 0.32, Math.min(w, h) * 0.32, 0.002, 20]} />
            <meshStandardMaterial color="#e4e4e1" roughness={0.5} />
          </mesh>
          {[
            [-0.008, 0.006],
            [0.008, 0.006],
            [0, -0.008],
          ].map(([x, y], i) => (
            <Box key={i} p={[x, h / 2 + y, d / 2 + 0.0015]} s={[0.003, 0.005, 0.001]} c={DARK} r={0.8} cast={false} />
          ))}
        </group>
      )
    case 'switch':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#f7f7f5" r={0.35} cast={false} />
          <Box p={[0, h / 2, d / 2 + 0.002]} s={[w * 0.55, h * 0.6, 0.004]} c="#ecece9" r={0.3} cast={false} />
        </group>
      )
    case 'data_point':
      return (
        <group>
          <Box p={[0, h / 2, 0]} s={[w, h, d]} c="#f7f7f5" r={0.35} cast={false} />
          <mesh position={[-w * 0.18, h / 2, d / 2 + 0.0005]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[w * 0.1, w * 0.1, 0.002, 14]} />
            <meshStandardMaterial color="#9aa0a6" roughness={0.4} metalness={0.3} />
          </mesh>
          <Box p={[w * 0.2, h / 2, d / 2 + 0.0008]} s={[w * 0.22, h * 0.2, 0.001]} c={DARK} r={0.8} cast={false} />
        </group>
      )
    default:
      return null
  }
}
