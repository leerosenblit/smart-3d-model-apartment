import * as THREE from 'three'

/** Colours of a wood-grain texture: base fill, dark and light grain streaks ("r,g,b"), knot rings. */
export interface WoodPalette {
  base: string
  dark: string
  light: string
  knot: string
}

/** Warm stained oak (the vintage cabinet's original finish). */
export const STAINED_OAK: WoodPalette = { base: '#74441f', dark: '40,20,8', light: '190,130,70', knot: 'rgba(45,22,8,0.25)' }
/** Light natural oak laminate (the nightstand's original frame). */
export const NATURAL_OAK: WoodPalette = { base: '#d3ad7c', dark: '120,82,42', light: '238,212,168', knot: 'rgba(110,72,36,0.18)' }

/**
 * Wood-grain canvas texture in a wood's own colours, or (no palette) the same grain as soft luminance, to tint with a
 * paint colour. Every variant draws the same grain, so painted wood keeps the original's pattern.
 */
export function grainTexture(palette?: WoodPalette): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.fillStyle = palette ? palette.base : '#e6e6e6'
  g.fillRect(0, 0, size, size)
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 380; i++) {
    const x = rnd() * size
    const w = 0.6 + rnd() * 2.6
    const dark = rnd() < 0.62
    const a = 0.05 + rnd() * 0.2
    g.fillStyle = palette
      ? dark
        ? `rgba(${palette.dark},${a})`
        : `rgba(${palette.light},${a * 0.8})`
      : dark
        ? `rgba(90,90,90,${a * 0.55})`
        : `rgba(255,255,255,${a * 0.5})`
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
    g.strokeStyle = palette ? palette.knot : 'rgba(80,80,80,0.12)'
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
