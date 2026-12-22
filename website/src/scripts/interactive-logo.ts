import { POINCARE_LOGO_PATH_D } from '../lib/logo-path.generated'

export type InteractiveLogoHandle = {
  destroy: () => void
}

const C = 560
const R = 548
const SIZE = 1120

function buildContours(original: string) {
  return original
    .split('Z')
    .filter((s) => s.trim())
    .map((s) => {
      const p = [...s.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [
        ((+m[1] - C) / R) as number,
        ((+m[2] - C) / R) as number,
      ])
      const out: Array<[number, number]> = []
      for (let i = 0; i < p.length; i++) {
        const a = p[i]
        const b = p[(i + 1) % p.length]
        const n = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) * R) / 4))
        for (let j = 0; j < n; j++) {
          out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
        }
      }
      return out
    })
}

function applyCanvasDpi(canvas: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = SIZE * dpr
  canvas.height = SIZE * dpr
  const ctx = canvas.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return dpr
}

export function mountInteractiveLogo(root: HTMLElement): InteractiveLogoHandle {
  const canvas = root.querySelector('canvas')
  const resetButton = root.querySelector<HTMLButtonElement>('button[data-logo-reset]')
  if (!canvas) throw new Error('Interactive logo canvas not found')

  const original = POINCARE_LOGO_PATH_D
  const staticPath = new Path2D(original)
  const contours = buildContours(original)
  applyCanvasDpi(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')

  let x = 0
  let y = 0
  let tx = 0
  let ty = 0
  let raf = 0
  let last = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const draw = () => {
    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.fillStyle = '#222629'
    ctx.beginPath()
    ctx.arc(C, C, R, 0, 2 * Math.PI)
    ctx.fill()
    ctx.fillStyle = '#fff'
    if (x === 0 && y === 0) {
      ctx.fill(staticPath, 'evenodd')
      return
    }
    ctx.save()
    ctx.clip()
    ctx.beginPath()
    for (const poly of contours) {
      for (let i = 0; i < poly.length; i++) {
        const [u, v] = poly[i]
        const a = 1 + x * u + y * v
        const b = x * v - y * u
        const n = a * a + b * b
        const X = C + (R * ((u + x) * a + (v + y) * b)) / n
        const Y = C + (R * ((v + y) * a - (u + x) * b)) / n
        if (i === 0) ctx.moveTo(X, Y)
        else ctx.lineTo(X, Y)
      }
      ctx.closePath()
    }
    ctx.fill('evenodd')
    ctx.restore()
  }

  const frame = (t: number) => {
    const dt = last ? Math.min(50, t - last) : 16
    last = t
    const f = reduced.matches ? 1 : 1 - Math.exp(-dt / 85)
    x += (tx - x) * f
    y += (ty - y) * f
    if (Math.hypot(tx - x, ty - y) < 0.0001) {
      x = tx
      y = ty
      draw()
      raf = 0
      last = 0
      root.dataset.logoAnimating = 'false'
      return
    }
    draw()
    raf = requestAnimationFrame(frame)
    root.dataset.logoAnimating = 'true'
  }

  const target = (a: number, b: number) => {
    let na = a
    let nb = b
    const n = Math.hypot(na, nb)
    if (n > 0.3) {
      na *= 0.3 / n
      nb *= 0.3 / n
    }
    tx = na
    ty = nb
    if (reduced.matches) {
      x = tx
      y = ty
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      last = 0
      draw()
      root.dataset.logoAnimating = 'false'
      return
    }
    if (!raf) raf = requestAnimationFrame(frame)
  }

  const pointerMove = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect()
    const u = (((e.clientX - b.left) / b.width) * SIZE - C) / R
    const v = (((e.clientY - b.top) / b.height) * SIZE - C) / R
    if (Math.hypot(u, v) > 1) target(0, 0)
    else target(0.3 * u, 0.3 * v)
  }

  const pointerEnd = () => target(0, 0)

  const keydown = (e: KeyboardEvent) => {
    const m: Record<string, [number, number]> = {
      ArrowLeft: [-0.25, 0],
      ArrowRight: [0.25, 0],
      ArrowUp: [0, -0.25],
      ArrowDown: [0, 0.25],
      Escape: [0, 0],
    }
    if (m[e.key]) {
      e.preventDefault()
      target(...m[e.key])
    }
  }

  const onResize = () => {
    applyCanvasDpi(canvas)
    draw()
  }

  const onReset = () => target(0, 0)

  canvas.addEventListener('pointermove', pointerMove)
  for (const event of ['pointerleave', 'pointercancel', 'pointerup', 'blur'] as const) {
    canvas.addEventListener(event, pointerEnd)
  }
  canvas.addEventListener('keydown', keydown)
  window.addEventListener('resize', onResize)
  resetButton?.addEventListener('click', onReset)

  draw()

  return {
    destroy() {
      if (raf) cancelAnimationFrame(raf)
      canvas.removeEventListener('pointermove', pointerMove)
      for (const event of ['pointerleave', 'pointercancel', 'pointerup', 'blur'] as const) {
        canvas.removeEventListener(event, pointerEnd)
      }
      canvas.removeEventListener('keydown', keydown)
      window.removeEventListener('resize', onResize)
      resetButton?.removeEventListener('click', onReset)
    },
  }
}