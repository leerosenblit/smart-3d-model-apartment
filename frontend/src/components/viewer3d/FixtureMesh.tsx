import { Edges } from '@react-three/drei'
import type { FixtureKind, KitchenFinish } from '../../types'
import { cmToM } from '../../utils/units'
import { ExtraFixtureMesh } from './FixtureMeshExtra'

const CERAMIC = '#f6f7f8'
const CHROME = '#b9bfc6'

/** Metric helper: all sizes are given in cm and converted here (meters live only in the 3D layer). */
const m = cmToM

interface Props {
  kind: FixtureKind
  widthCm: number
  depthCm: number
  heightCm: number
  tint?: string
  finish?: KitchenFinish
}

/**
 * Procedural bathroom / utility fixtures for the 3D preview. Local frame matches placed items:
 * origin at bottom-center on the floor, back (against the wall) at -z, front at +z.
 */
export function FixtureMesh({ kind, widthCm, depthCm, heightCm, tint, finish }: Props) {
  const w = m(widthCm)
  const d = m(depthCm)
  const h = m(heightCm)

  switch (kind) {
    case 'toilet': {
      const tankD = d * 0.28
      return (
        <group>
          {/* cistern against the wall */}
          <mesh position={[0, h * 0.62, -d / 2 + tankD / 2]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.92, h * 0.52, tankD]} />
            <meshStandardMaterial color={CERAMIC} roughness={0.25} />
          </mesh>
          {/* pedestal + bowl */}
          <mesh position={[0, h * 0.2, -d * 0.1]} castShadow>
            <boxGeometry args={[w * 0.45, h * 0.4, d * 0.5]} />
            <meshStandardMaterial color={CERAMIC} roughness={0.25} />
          </mesh>
          <mesh position={[0, h * 0.44, d * 0.12]} scale={[1, 0.38, 1.28]} castShadow>
            <cylinderGeometry args={[w * 0.46, w * 0.38, d * 0.55, 28]} />
            <meshStandardMaterial color={CERAMIC} roughness={0.25} />
          </mesh>
          {/* seat */}
          <mesh position={[0, h * 0.5, d * 0.12]} scale={[1, 1, 1.28]}>
            <cylinderGeometry args={[w * 0.43, w * 0.43, d * 0.03, 28]} />
            <meshStandardMaterial color="#e3e6e8" roughness={0.4} />
          </mesh>
          <mesh position={[w * 0.28, h * 0.9, -d / 2 + tankD * 0.6]}>
            <cylinderGeometry args={[w * 0.05, w * 0.05, h * 0.03, 16]} />
            <meshStandardMaterial color={CHROME} metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      )
    }
    case 'sink': {
      const counter = h * 0.94
      return (
        <group>
          {/* vanity cabinet */}
          <mesh position={[0, counter / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, counter, d]} />
            <meshStandardMaterial color={tint ?? '#d8c7ae'} roughness={0.55} />
            <Edges color="#8a7a63" />
          </mesh>
          {/* ceramic top + basin */}
          <mesh position={[0, counter + h * 0.015, 0]}>
            <boxGeometry args={[w * 1.02, h * 0.03, d * 1.02]} />
            <meshStandardMaterial color={CERAMIC} roughness={0.25} />
          </mesh>
          <mesh position={[0, counter + h * 0.034, d * 0.06]} scale={[1, 0.25, 0.8]}>
            <cylinderGeometry args={[w * 0.32, w * 0.26, d * 0.55, 28]} />
            <meshStandardMaterial color="#e9eef1" roughness={0.2} />
          </mesh>
          {/* tap */}
          <mesh position={[0, counter + h * 0.1, -d * 0.3]}>
            <cylinderGeometry args={[w * 0.025, w * 0.025, h * 0.14, 12]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, counter + h * 0.165, -d * 0.2]}>
            <boxGeometry args={[w * 0.04, h * 0.02, d * 0.22]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.2} />
          </mesh>
          {/* mirror on the wall */}
          <mesh position={[0, counter + h * 0.55, -d / 2 + 0.01]}>
            <boxGeometry args={[w * 0.9, h * 0.55, 0.015]} />
            <meshStandardMaterial color="#cfe6ee" metalness={0.9} roughness={0.08} />
          </mesh>
        </group>
      )
    }
    case 'bathtub': {
      const rim = h
      return (
        <group>
          <mesh position={[0, rim / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, rim, d]} />
            <meshStandardMaterial color={CERAMIC} roughness={0.25} />
          </mesh>
          {/* inner basin (slightly lower, tinted) */}
          <mesh position={[0, rim - 0.004, 0]}>
            <boxGeometry args={[w * 0.9, 0.01, d * 0.8]} />
            <meshStandardMaterial color="#cfe5ee" roughness={0.1} />
          </mesh>
          {/* pivoting frosted-striped glass screen at the far end */}
          <mesh position={[w / 2 - 0.02, rim + 0.7, d * 0.2]}>
            <boxGeometry args={[0.012, 1.4, d * 0.58]} />
            <meshPhysicalMaterial color="#d7ecf3" transparent opacity={0.3} roughness={0.2} depthWrite={false} />
          </mesh>
          <mesh position={[w / 2 - 0.02, rim + 1.4, d * 0.2]}>
            <boxGeometry args={[0.02, 0.02, d * 0.6]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.25} />
          </mesh>
          {/* tap at the head end */}
          <mesh position={[-w / 2 + w * 0.06, rim + h * 0.1, 0]}>
            <cylinderGeometry args={[d * 0.025, d * 0.025, h * 0.22, 12]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.2} />
          </mesh>
        </group>
      )
    }
    case 'shower': {
      const glass = h
      return (
        <group>
          <mesh position={[0, 0.03, 0]} receiveShadow>
            <boxGeometry args={[w, 0.06, d]} />
            <meshStandardMaterial color="#e8ebed" roughness={0.5} />
          </mesh>
          {/* glass panels on the two open sides (front and side) */}
          <mesh position={[0, glass / 2, d / 2 - 0.01]}>
            <boxGeometry args={[w, glass, 0.012]} />
            <meshPhysicalMaterial color="#cfe9f2" transparent opacity={0.22} roughness={0.05} depthWrite={false} />
          </mesh>
          <mesh position={[w / 2 - 0.01, glass / 2, 0]}>
            <boxGeometry args={[0.012, glass, d]} />
            <meshPhysicalMaterial color="#cfe9f2" transparent opacity={0.22} roughness={0.05} depthWrite={false} />
          </mesh>
          {/* rain head + arm */}
          <mesh position={[0, glass * 0.97, -d * 0.3]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[w * 0.2, w * 0.2, 0.02, 24]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.25} />
          </mesh>
        </group>
      )
    }
    case 'counter': {
      // kitchen base-cabinet run: worktop, splashback, doors, a sink at the left end (the hob is a placed product)
      const top = h
      const topT = 0.04
      const plinth = 0.1
      const body = top - topT - plinth
      const doors = Math.max(2, Math.round(w / 0.45))
      const dw = w / doors
      return (
        <group>
          <mesh position={[0, plinth / 2, -0.01]} receiveShadow>
            <boxGeometry args={[w - 0.04, plinth, d - 0.1]} />
            <meshStandardMaterial color="#3b3b3d" roughness={0.8} />
          </mesh>
          <mesh position={[0, plinth + body / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, body, d - 0.02]} />
            <meshStandardMaterial color="#e9e6df" roughness={0.6} />
          </mesh>
          {Array.from({ length: doors }, (_, i) => (
            <group key={i}>
              <mesh position={[-w / 2 + dw * (i + 0.5), plinth + body / 2, d / 2 - 0.008]}>
                <boxGeometry args={[dw - 0.006, body - 0.01, 0.018]} />
                <meshStandardMaterial color="#f1efe9" roughness={0.45} />
              </mesh>
              <mesh position={[-w / 2 + dw * (i + 0.5), top - topT - 0.07, d / 2 + 0.006]}>
                <boxGeometry args={[Math.min(0.16, dw * 0.4), 0.012, 0.012]} />
                <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.25} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, top - topT / 2, 0.005]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.01, topT, d + 0.02]} />
            <meshStandardMaterial color="#6d6a66" roughness={0.35} />
          </mesh>
          <mesh position={[0, top + 0.25, -d / 2 + 0.006]}>
            <boxGeometry args={[w, 0.5, 0.012]} />
            <meshStandardMaterial color="#ddd8cf" roughness={0.3} />
          </mesh>
          <mesh position={[-w / 2 + 0.42, top + 0.0005, 0.02]}>
            <boxGeometry args={[0.52, 0.004, 0.4]} />
            <meshStandardMaterial color="#aeb4ba" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[-w / 2 + 0.42, top + 0.12, -d / 2 + 0.07]}>
            <cylinderGeometry args={[0.012, 0.012, 0.24, 12]} />
            <meshStandardMaterial color={CHROME} metalness={0.85} roughness={0.2} />
          </mesh>
          <mesh position={[-w / 2 + 0.42, top + 0.235, -d / 2 + 0.13]}>
            <boxGeometry args={[0.02, 0.02, 0.14]} />
            <meshStandardMaterial color={CHROME} metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      )
    }
    case 'towel':
      // a towel hanging flat against the wall with a lighter stripe near the hem
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={tint ?? '#d9c7b0'} roughness={0.95} />
          </mesh>
          <mesh position={[0, h * 0.14, d / 2 + 0.0008]}>
            <boxGeometry args={[w * 0.96, h * 0.05, 0.002]} />
            <meshStandardMaterial color="#f4f1ea" roughness={0.95} />
          </mesh>
        </group>
      )
    case 'bath_mat':
      return (
        <group>
          <mesh position={[0, h / 2, 0]} receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={tint ?? '#c9d3cd'} roughness={1} />
          </mesh>
          <mesh position={[0, h + 0.0005, 0]}>
            <boxGeometry args={[w * 0.86, 0.001, d * 0.72]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.25} roughness={1} />
          </mesh>
        </group>
      )
    case 'laundry_basket': {
      const r = Math.min(w, d) / 2
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[r, r * 0.88, h, 28, 1, true]} />
            <meshStandardMaterial color="#c9ad82" roughness={0.9} side={2} />
          </mesh>
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[r * 0.88, r * 0.88, 0.02, 28]} />
            <meshStandardMaterial color="#b89a6d" roughness={0.9} />
          </mesh>
          {[0.25, 0.5, 0.75].map((t) => (
            <mesh key={t} position={[0, h * t, 0]}>
              <cylinderGeometry args={[r * (1 - 0.12 * (1 - t)) + 0.002, r * (1 - 0.12 * (1 - t)) + 0.002, 0.012, 28, 1, true]} />
              <meshStandardMaterial color="#a88a5e" roughness={1} side={2} />
            </mesh>
          ))}
          <mesh position={[0, h * 0.93, 0]} scale={[1, 0.5, 1]}>
            <sphereGeometry args={[r * 0.82, 20, 12]} />
            <meshStandardMaterial color="#e6e1d8" roughness={1} />
          </mesh>
        </group>
      )
    }
    case 'plant': {
      const potH = h * 0.32
      const r = Math.min(w, d) / 2
      return (
        <group>
          <mesh position={[0, potH / 2, 0]} castShadow>
            <cylinderGeometry args={[r * 0.8, r * 0.58, potH, 24]} />
            <meshStandardMaterial color="#d8d2c6" roughness={0.8} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => {
            const a = i * 2.4
            return (
              <mesh key={i} position={[Math.cos(a) * r * 0.5, potH + h * (0.22 + 0.075 * (i % 5)), Math.sin(a) * r * 0.5]} scale={[1, 0.8, 1]} castShadow>
                <sphereGeometry args={[r * (0.62 - 0.03 * (i % 4)), 14, 10]} />
                <meshStandardMaterial color={['#4f8a52', '#3f7a48', '#5d9a5a'][i % 3]} roughness={0.85} />
              </mesh>
            )
          })}
        </group>
      )
    }
    case 'toilet_roll':
      return (
        <group>
          <mesh position={[0, h / 2, -d / 2 + 0.006]}>
            <boxGeometry args={[w * 0.5, h * 0.7, 0.012]} />
            <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, h * 0.5, -d / 2 + 0.05]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[Math.min(h, d) * 0.42, Math.min(h, d) * 0.42, w * 0.85, 20]} />
            <meshStandardMaterial color="#f7f7f5" roughness={0.9} />
          </mesh>
        </group>
      )
    case 'washer':
    case 'dryer':
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color="#f1f3f5" roughness={0.35} />
          </mesh>
          <mesh position={[0, h * 0.5, d / 2 + 0.001]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[w * 0.3, w * 0.3, 0.01, 28]} />
            <meshStandardMaterial color="#4a5560" metalness={0.6} roughness={0.15} />
          </mesh>
        </group>
      )
    default:
      return <ExtraFixtureMesh kind={kind} widthCm={widthCm} depthCm={depthCm} heightCm={heightCm} tint={tint} finish={finish} />
  }
}
