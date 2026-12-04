import { RoundedBox } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { PaintSettings } from '../../types'
import { DEFAULT_PAINT, HARDWARE_FINISHES } from '../../utils/customModels'
import { cmToM } from '../../utils/units'

// Reference size of the model (m); the placed item's real size scales it.
const W = 0.65
const D = 0.4
const H = 0.7

/** Wood-grain canvas texture: warm stained oak (colour) or the same grain as soft luminance (to tint with paint). */
function grainTexture(colour: boolean): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.fillStyle = colour ? '#74441f' : '#e6e6e6'
  g.fillRect(0, 0, size, size)
  let seed = 7 // same grain for both so painted wood keeps the oak's pattern
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 380; i++) {
    const x = rnd() * size
    const w = 0.6 + rnd() * 2.6
    const dark = rnd() < 0.62
    const a = 0.05 + rnd() * 0.2
    g.fillStyle = colour ? (dark ? `rgba(40,20,8,${a})` : `rgba(190,130,70,${a * 0.8})`) : dark ? `rgba(90,90,90,${a * 0.55})` : `rgba(255,255,255,${a * 0.5})`
    g.beginPath()
    g.moveTo(x, 0)
    const wob = (rnd() - 0.5) * 14
    g.bezierCurveTo(x + wob, size * 0.33, x - wob, size * 0.66, x + wob * 0.4, size)
    g.lineTo(x + w + wob * 0.4, size)
    g.bezierCurveTo(x + w - wob, size * 0.66, x + w + wob, size * 0.33, x + w, 0)
    g.fill()
  }
  for (let k = 0; k < 14; k++) {
    // a few oval knots / cathedral figures
    const x = rnd() * size
    const y = rnd() * size
    g.strokeStyle = colour ? 'rgba(45,22,8,0.25)' : 'rgba(80,80,80,0.12)'
    g.lineWidth = 1
    for (let r = 2; r < 9; r += 2) {
      g.beginPath()
      g.ellipse(x, y, r * 0.8, r * 3.2, 0, 0, Math.PI * 2)
      g.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

interface Props {
  widthCm: number
  depthCm: number
  heightCm: number
  paint?: PaintSettings
}

/**
 * Vintage two-door glass-front cabinet (65 x 40 x 70 cm): solid-wood carcass with a moulded overhanging top, two framed
 * doors with a cross mullion (four panes each) behind clear glass, an inner shelf, antique brass back-plates with oval
 * knobs and four bun feet. Everything is repaintable live: original stained oak, or any paint colour that keeps the wood
 * grain visible; two-tone keeps the top in natural wood; the hardware finish is separate and never painted.
 * Origin = bottom-centre on the floor, front = +z.
 */
export function VintageCabinet({ widthCm, depthCm, heightCm, paint = DEFAULT_PAINT }: Props) {
  const oakMap = useMemo(() => grainTexture(true), [])
  const grayMap = useMemo(() => grainTexture(false), [])
  const painted = paint.color !== null
  const oak = useMemo(() => new THREE.MeshStandardMaterial({ map: oakMap, roughness: 0.5, metalness: 0 }), [oakMap])
  const paintMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: grayMap, color: paint.color ?? '#ffffff', roughness: 0.62, metalness: 0 }),
    [grayMap, paint.color],
  )
  const glass = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({ color: '#cfdde3', transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, clearcoat: 1, depthWrite: false }),
    [],
  )
  const hw = HARDWARE_FINISHES[paint.hardware] ?? HARDWARE_FINISHES.brass
  const hardware = useMemo(() => new THREE.MeshStandardMaterial({ color: hw.color, metalness: hw.metalness, roughness: hw.roughness }), [hw])
  const body = painted ? paintMat : oak
  const top = painted && !paint.twoTone ? paintMat : oak
  const darkFeet = useMemo(() => new THREE.MeshStandardMaterial({ map: oakMap, color: '#6b4a34', roughness: 0.45 }), [oakMap])
  const feetMat = painted && !paint.twoTone ? paintMat : darkFeet

  const sx = cmToM(widthCm) / W
  const sy = cmToM(heightCm) / H
  const sz = cmToM(depthCm) / D

  const doorW = 0.3
  const doorH = 0.57
  const doorY = 0.378
  const doorZ = 0.19
  const stile = 0.05
  const railTop = 0.075
  const railBot = 0.06
  const paneW = doorW - 2 * stile
  const paneH = doorH - railTop - railBot

  return (
    <group scale={[sx, sy, sz]}>
      {/* bun feet, tucked in from the corners */}
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <mesh key={`${x}${z}`} position={[x * 0.255, 0.029, z * 0.145]} scale={[1, 0.95, 1]} castShadow material={feetMat}>
            <sphereGeometry args={[0.03, 20, 14]} />
          </mesh>
        )),
      )}
      {/* thin bottom trim lip */}
      <RoundedBox args={[0.646, 0.024, 0.394]} radius={0.007} smoothness={2} position={[0, 0.07, 0]} castShadow receiveShadow material={body} />
      {/* carcass: sides, back, bottom, inner top and the middle shelf (visible through the glass) */}
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.302, 0.377, -0.005]} castShadow receiveShadow material={body}>
          <boxGeometry args={[0.016, 0.59, 0.37]} />
        </mesh>
      ))}
      <mesh position={[0, 0.377, -0.185]} receiveShadow material={body}>
        <boxGeometry args={[0.6, 0.59, 0.012]} />
      </mesh>
      <mesh position={[0, 0.09, -0.005]} material={body}>
        <boxGeometry args={[0.6, 0.016, 0.37]} />
      </mesh>
      <mesh position={[0, 0.664, -0.005]} material={body}>
        <boxGeometry args={[0.6, 0.016, 0.37]} />
      </mesh>
      <mesh position={[0, 0.38, -0.01]} receiveShadow material={body}>
        <boxGeometry args={[0.6, 0.016, 0.36]} />
      </mesh>
      {/* slightly overhanging top with moulded rounded edges */}
      <RoundedBox args={[0.65, 0.028, 0.4]} radius={0.012} smoothness={3} position={[0, 0.686, 0]} castShadow receiveShadow material={top} />

      {/* two framed doors */}
      {[-1, 1].map((s) => {
        const cx = s * 0.1525
        return (
          <group key={s} position={[cx, doorY, doorZ]}>
            {/* stiles, top and bottom rails */}
            {[-1, 1].map((e) => (
              <mesh key={e} position={[e * (doorW / 2 - stile / 2), 0, 0]} castShadow material={body}>
                <boxGeometry args={[stile, doorH, 0.02]} />
              </mesh>
            ))}
            <mesh position={[0, doorH / 2 - railTop / 2, 0]} castShadow material={body}>
              <boxGeometry args={[doorW - 2 * stile + 0.002, railTop, 0.02]} />
            </mesh>
            <mesh position={[0, -doorH / 2 + railBot / 2, 0]} castShadow material={body}>
              <boxGeometry args={[doorW - 2 * stile + 0.002, railBot, 0.02]} />
            </mesh>
            {/* cross mullion: one vertical, one horizontal bar -> four panes */}
            <mesh position={[0, -0.0375 + 0.0, 0.002]} material={body}>
              <boxGeometry args={[0.018, paneH, 0.016]} />
            </mesh>
            <mesh position={[0, -0.03, 0.002]} material={body}>
              <boxGeometry args={[paneW, 0.018, 0.016]} />
            </mesh>
            {/* scalloped / arched top edge above the upper panes: angled corner blocks make the wave profile */}
            {[-1, 1].flatMap((p) =>
              [-1, 1].map((q) => (
                <mesh
                  key={`${p}${q}`}
                  position={[p * (paneW / 4 + q * (paneW / 4 - 0.012)), doorH / 2 - railTop - 0.006, 0.002]}
                  rotation={[0, 0, (q * Math.PI) / 4]}
                  material={body}
                >
                  <boxGeometry args={[0.03, 0.03, 0.016]} />
                </mesh>
              )),
            )}
            {/* clear, slightly reflective glass */}
            <mesh position={[0, -0.0375 + 0.0, -0.002]} material={glass} renderOrder={2}>
              <boxGeometry args={[paneW + 0.004, paneH + 0.004, 0.004]} />
            </mesh>
            {/* antique back-plate with an oval knob, near the inner upper edge */}
            <group position={[-s * (doorW / 2 - 0.03), 0.07, 0.012]}>
              <mesh material={hardware}>
                <boxGeometry args={[0.016, 0.09, 0.004]} />
              </mesh>
              <mesh position={[0, 0.05, 0]} scale={[1, 0.8, 0.5]} material={hardware}>
                <sphereGeometry args={[0.009, 12, 10]} />
              </mesh>
              <mesh position={[0, -0.05, 0]} scale={[1, 0.8, 0.5]} material={hardware}>
                <sphereGeometry args={[0.008, 12, 10]} />
              </mesh>
              <mesh position={[0, 0, 0.008]} scale={[1, 1.4, 0.8]} material={hardware}>
                <sphereGeometry args={[0.011, 16, 12]} />
              </mesh>
            </group>
          </group>
        )
      })}
    </group>
  )
}
