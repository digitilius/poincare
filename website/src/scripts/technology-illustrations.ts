export type TechIllustrationHandle = { destroy: () => void }

function readThemeColors() {
  const s = getComputedStyle(document.documentElement)
  return {
    text: s.getPropertyValue('--color-text').trim() || '#15181c',
    muted: s.getPropertyValue('--color-text-muted').trim() || '#4a5560',
    border: s.getPropertyValue('--color-border').trim() || '#c5ccd3',
    disk: s.getPropertyValue('--color-disk').trim() || '#222629',
    geodesic: s.getPropertyValue('--color-geodesic').trim() || '#64748b',
    surface: s.getPropertyValue('--color-surface').trim() || '#ffffff',
    accent: s.getPropertyValue('--color-link').trim() || '#1d4ed8',
  }
}

function applyDpi(canvas: HTMLCanvasElement, cssW: number, cssH: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.dataset.logicalW = String(cssW)
  canvas.dataset.logicalH = String(cssH)
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  const ctx = canvas.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function mountGrowth(canvas: HTMLCanvasElement): TechIllustrationHandle {
  const W = 640
  const H = 360
  const ctx = applyDpi(canvas, W, H)
  if (!ctx) return { destroy() {} }

  let t = 0
  let raf = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const euclideanPerimeter = (r: number) => 2 * Math.PI * r
  const hyperbolicPerimeter = (rho: number) => 2 * Math.PI * Math.sinh(rho)

  const draw = () => {
    const c = readThemeColors()
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = c.surface
    ctx.fillRect(0, 0, W, H)

    const maxR = reduced.matches ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t))
    const rho = 1.6 * maxR

    const leftCx = W * 0.28
    const rightCx = W * 0.72
    const cy = H * 0.55
    const scale = 72

    const drawDisk = (cx: number, label: string, perimeter: number, fillAlpha: number) => {
      const rPx = Math.min(scale * maxR, scale * 0.95)
      ctx.strokeStyle = c.border
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, cy, scale, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.fillStyle = c.disk
      ctx.globalAlpha = fillAlpha
      ctx.beginPath()
      ctx.arc(cx, cy, rPx, 0, 2 * Math.PI)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = c.text
      ctx.font = '600 14px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, cx, H * 0.14)
      ctx.font = '12px system-ui, sans-serif'
      ctx.fillStyle = c.muted
      ctx.fillText(`radius ≈ ${maxR.toFixed(2)}`, cx, H * 0.2)
      ctx.fillText(`perimeter ∝ ${perimeter.toFixed(1)}`, cx, H * 0.9)
    }

    drawDisk(leftCx, 'Euclidean disk 𝔼²', euclideanPerimeter(maxR), 0.18)
    drawDisk(rightCx, 'Poincaré disk 𝔻', hyperbolicPerimeter(rho), 0.35)

    ctx.fillStyle = c.text
    ctx.font = '13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Equal graph depth packs more boundary in hyperbolic geometry', W / 2, H * 0.96)
  }

  const tick = () => {
    t += 0.016
    draw()
    if (!reduced.matches) raf = requestAnimationFrame(tick)
  }

  const onTheme = () => draw()
  const onReduce = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    draw()
    if (!reduced.matches) raf = requestAnimationFrame(tick)
  }

  window.addEventListener('poincare-site-theme', onTheme)
  reduced.addEventListener('change', onReduce)
  draw()
  if (!reduced.matches) raf = requestAnimationFrame(tick)

  return {
    destroy() {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('poincare-site-theme', onTheme)
      reduced.removeEventListener('change', onReduce)
    },
  }
}

function poincareDistance(z1: [number, number], z2: [number, number]): number {
  const [x1, y1] = z1
  const [x2, y2] = z2
  const d2 = (x1 - x2) ** 2 + (y1 - y2) ** 2
  const denom = (1 - x1 * x1 - y1 * y1) * (1 - x2 * x2 - y2 * y2)
  const arg = 1 + (2 * d2) / Math.max(denom, 1e-9)
  return Math.acosh(Math.max(1, arg))
}

function geodesicEndpoints(a: [number, number], b: [number, number]) {
  const [x1, y1] = a
  const [x2, y2] = b
  if (Math.hypot(x1 - x2, y1 - y2) < 1e-6) return null
  const cross = x1 * y2 - x2 * y1
  if (Math.abs(cross) < 1e-5) {
    return { type: 'diameter' as const, a, b }
  }
  const nx = x2 - x1
  const ny = y2 - y1
  const cx = -ny / cross
  const cy = nx / cross
  const r = Math.hypot(x1 - cx, y1 - cy)
  return { type: 'arc' as const, cx, cy, r, a, b }
}

function mountGeodesics(canvas: HTMLCanvasElement): TechIllustrationHandle {
  const W = 640
  const H = 360
  const ctx = applyDpi(canvas, W, H)
  if (!ctx) return { destroy() {} }

  let a: [number, number] = [-0.45, 0.1]
  let b: [number, number] = [0.35, -0.25]
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const disk = () => {
    const cx = W / 2
    const cy = H / 2
    const R = Math.min(W, H) * 0.38
    return { cx, cy, R }
  }

  const toDisk = (px: number, py: number): [number, number] => {
    const { cx, cy, R } = disk()
    let x = (px - cx) / R
    let y = (py - cy) / R
    const m = Math.hypot(x, y)
    if (m > 0.995) {
      x *= 0.995 / m
      y *= 0.995 / m
    }
    return [x, y]
  }

  const toPx = (x: number, y: number) => {
    const { cx, cy, R } = disk()
    return [cx + x * R, cy + y * R] as const
  }

  const draw = () => {
    const c = readThemeColors()
    const { cx, cy, R } = disk()
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = c.surface
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = c.disk
    ctx.globalAlpha = 0.12
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = c.disk
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.stroke()

    const geo = geodesicEndpoints(a, b)
    ctx.strokeStyle = c.accent
    ctx.lineWidth = 2
    if (geo?.type === 'diameter') {
      const [x1, y1] = toPx(geo.a[0], geo.a[1])
      const [x2, y2] = toPx(geo.b[0], geo.b[1])
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    } else if (geo?.type === 'arc') {
      const ang = (x: number, y: number) => Math.atan2(y - geo.cy, x - geo.cx)
      const t1 = ang(geo.a[0], geo.a[1])
      const t2 = ang(geo.b[0], geo.b[1])
      const [px1, py1] = toPx(geo.a[0], geo.a[1])
      const [px2, py2] = toPx(geo.b[0], geo.b[1])
      const rcx = cx + geo.cx * R
      const rcy = cy + geo.cy * R
      const rr = geo.r * R
      ctx.beginPath()
      ctx.arc(rcx, rcy, rr, t1, t2, t2 < t1)
      ctx.stroke()
      void px1
      void py1
      void px2
      void py2
    }

    const dist = poincareDistance(a, b)
    for (const [p, color] of [
      [a, c.accent],
      [b, c.geodesic],
    ] as const) {
      const [px, py] = toPx(p[0], p[1])
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(px, py, 5, 0, 2 * Math.PI)
      ctx.fill()
    }

    ctx.fillStyle = c.text
    ctx.font = '13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(
      reduced.matches ? 'Click to place endpoints (reduced motion)' : 'Click to set geodesic endpoints',
      W / 2,
      24,
    )
    ctx.fillStyle = c.muted
    ctx.font = '12px system-ui, sans-serif'
    ctx.fillText(`Hyperbolic distance d(a,b) ≈ ${dist.toFixed(2)}`, W / 2, H - 16)
  }

  const onClick = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const py = ((e.clientY - rect.top) / rect.height) * H
    const p = toDisk(px, py)
    if (e.shiftKey) b = p
    else a = p
    draw()
  }

  window.addEventListener('poincare-site-theme', draw)
  canvas.addEventListener('click', onClick)
  draw()

  return {
    destroy() {
      window.removeEventListener('poincare-site-theme', draw)
      canvas.removeEventListener('click', onClick)
    },
  }
}

function kleinFromPoincare(x: number, y: number): [number, number] {
  const r2 = x * x + y * y
  const d = 1 + Math.sqrt(1 - r2)
  return [(2 * x) / d, (2 * y) / d]
}

function upperHalfFromPoincare(x: number, y: number): [number, number] {
  const denom = (1 - y) ** 2 + x * x
  return [(2 * x) / denom, (1 - r2fix(x, y)) / denom]
}

function r2fix(x: number, y: number) {
  return x * x + y * y
}

function mobiusApply(z: [number, number], w: [number, number]): [number, number] {
  const [x, y] = z
  const [u, v] = w
  const nr = x + u
  const ni = y + v
  const dr = 1 + u * x + v * y
  const di = v * x - u * y
  const den2 = dr * dr + di * di
  if (den2 < 1e-12) return [0, 0]
  return [(nr * dr + ni * di) / den2, (ni * dr - nr * di) / den2]
}

function hyperboloidXYZ(x: number, y: number): [number, number, number] {
  const r2 = Math.min(r2fix(x, y), 0.999999)
  const denom = 1 - r2
  return [(2 * x) / denom, (2 * y) / denom, (1 + r2) / denom]
}

const BASE_TRIANGLE: [number, number][] = [
  [0.02, 0.02],
  [0.38, 0.06],
  [0.1, 0.32],
]

function mountModels(canvas: HTMLCanvasElement): TechIllustrationHandle {
  const W = 640
  const H = 440
  const ctx = applyDpi(canvas, W, H)
  if (!ctx) return { destroy() {} }

  let shift: [number, number] = [0.12, 0.06]
  let dragging = false
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const layout = () => {
    const pad = 14
    const top = 34
    const bottom = 26
    const gridH = H - top - bottom
    const cellW = (W - pad * 3) / 2
    const cellH = (gridH - pad) / 2
    return {
      poincare: { x: pad, y: top, w: cellW, h: cellH },
      klein: { x: pad * 2 + cellW, y: top, w: cellW, h: cellH },
      upper: { x: pad, y: top + cellH + pad, w: cellW, h: cellH },
      hyper: { x: pad * 2 + cellW, y: top + cellH + pad, w: cellW, h: cellH },
    }
  }

  const diskRadius = (panel: { w: number; h: number }) => Math.min(panel.w, panel.h) * 0.38

  const shiftedTriangle = (): [number, number][] => BASE_TRIANGLE.map((p) => mobiusApply(p, shift))

  const drawTriangle = (pts: [number, number][], map: (x: number, y: number) => [number, number], toPx: (u: number, v: number) => [number, number]) => {
    const c = readThemeColors()
    ctx.strokeStyle = c.accent
    ctx.fillStyle = c.accent
    ctx.globalAlpha = 0.12
    ctx.beginPath()
    for (let i = 0; i < pts.length; i++) {
      const [u, v] = map(pts[i][0], pts[i][1])
      const [px, py] = toPx(u, v)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.lineWidth = 1.75
    ctx.stroke()
    ctx.lineWidth = 1
  }

  const draw = () => {
    const c = readThemeColors()
    const panels = layout()
    const tri = shiftedTriangle()
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = c.surface
    ctx.fillRect(0, 0, W, H)

    const label = (panel: { x: number; y: number; w: number }, text: string) => {
      ctx.fillStyle = c.muted
      ctx.font = '11px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(text, panel.x + panel.w / 2, panel.y - 6)
    }

    const frame = (panel: { x: number; y: number; w: number; h: number }) => {
      ctx.strokeStyle = c.border
      ctx.beginPath()
      ctx.rect(panel.x + 4, panel.y + 4, panel.w - 8, panel.h - 8)
      ctx.stroke()
    }

    // Poincaré 𝔻
    const p = panels.poincare
    frame(p)
    label(p, 'Poincaré 𝔻')
    const pcx = p.x + p.w / 2
    const pcy = p.y + p.h / 2 + 4
    const pR = diskRadius(p)
    ctx.fillStyle = c.disk
    ctx.globalAlpha = 0.1
    ctx.beginPath()
    ctx.arc(pcx, pcy, pR, 0, 2 * Math.PI)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = c.disk
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pcx, pcy, pR, 0, 2 * Math.PI)
    ctx.stroke()
    ctx.lineWidth = 1
    drawTriangle(tri, (x, y) => [x, y], (u, v) => [pcx + u * pR, pcy + v * pR])

    // Klein
    const k = panels.klein
    frame(k)
    label(k, 'Beltrami–Klein 𝔻')
    const kcx = k.x + k.w / 2
    const kcy = k.y + k.h / 2 + 4
    const kR = diskRadius(k)
    ctx.strokeStyle = c.disk
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(kcx, kcy, kR, 0, 2 * Math.PI)
    ctx.stroke()
    ctx.lineWidth = 1
    drawTriangle(tri, kleinFromPoincare, (u, v) => [kcx + u * kR, kcy + v * kR])

    // Upper half-plane
    const u = panels.upper
    frame(u)
    label(u, 'Upper half-plane ℍ')
    const ucx = u.x + u.w / 2
    const axisY = u.y + u.h - 28
    const scaleU = u.w * 0.22
    const scaleV = u.h * 0.38
    ctx.strokeStyle = c.disk
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(u.x + 16, axisY)
    ctx.lineTo(u.x + u.w - 16, axisY)
    ctx.stroke()
    ctx.fillStyle = c.muted
    ctx.font = '9px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('Im(z)=0', u.x + u.w - 18, axisY + 12)
    ctx.textAlign = 'center'
    drawTriangle(tri, upperHalfFromPoincare, (uu, vv) => {
      if (vv <= 0) return [ucx, axisY]
      return [ucx + uu * scaleU, axisY - vv * scaleV]
    })

    // Hyperboloid sheet (projected silhouette + triangle)
    const h = panels.hyper
    frame(h)
    label(h, 'Hyperboloid 𝔹²')
    const hcx = h.x + h.w / 2
    const hcy = h.y + h.h / 2 + 6
    const hs = Math.min(h.w, h.h) * 0.22
    ctx.save()
    ctx.beginPath()
    ctx.rect(h.x, h.y, h.w, h.h)
    ctx.clip()
    ctx.strokeStyle = c.geodesic
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let t = -2.6; t <= 2.6; t += 0.08) {
      const X = Math.sinh(t)
      const Z = Math.cosh(t)
      const px = hcx + X * hs
      const py = hcy - (Z - 1) * hs * 0.55
      if (t === -2.6) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.lineWidth = 1
    drawTriangle(tri, (x, y) => [x, y], (x, y) => {
      const [X, Y, Z] = hyperboloidXYZ(x, y)
      return [hcx + X * hs * 0.45, hcy - (Z - 1) * hs * 0.45 - Y * hs * 0.35]
    })
    ctx.restore()

    ctx.fillStyle = c.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Drag or click the Poincaré panel (top left) to translate the triangle', W / 2, H - 20)
    ctx.font = '12px system-ui, sans-serif'
    ctx.fillText('Explanatory comparison — not Digitilius Poincaré renderer modes', W / 2, H - 6)
  }

  const pickPoincareDisk = (px: number, py: number): [number, number] | null => {
    const panels = layout()
    const panel = panels.poincare
    if (px < panel.x || px > panel.x + panel.w || py < panel.y || py > panel.y + panel.h) return null
    const pcx = panel.x + panel.w / 2
    const pcy = panel.y + panel.h / 2 + 4
    const pR = diskRadius(panel)
    let dx = (px - pcx) / pR
    let dy = (py - pcy) / pR
    const m = Math.hypot(dx, dy)
    if (m > 0.92) {
      dx *= 0.92 / m
      dy *= 0.92 / m
    }
    return [0.42 * dx, 0.42 * dy]
  }

  const setShift = (next: [number, number]) => {
    let [u, v] = next
    const m = Math.hypot(u, v)
    if (m > 0.42) {
      u *= 0.42 / m
      v *= 0.42 / m
    }
    shift = [u, v]
    draw()
  }

  const onPointerDown = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    const px = ((ev.clientX - rect.left) / rect.width) * W
    const py = ((ev.clientY - rect.top) / rect.height) * H
    const w = pickPoincareDisk(px, py)
    if (!w) return
    dragging = true
    canvas.setPointerCapture(ev.pointerId)
    setShift(w)
  }

  const onPointerMove = (ev: PointerEvent) => {
    if (!dragging) return
    const rect = canvas.getBoundingClientRect()
    const px = ((ev.clientX - rect.left) / rect.width) * W
    const py = ((ev.clientY - rect.top) / rect.height) * H
    const w = pickPoincareDisk(px, py)
    if (w) setShift(w)
  }

  const onPointerUp = () => {
    dragging = false
  }

  const onKeyDown = (ev: KeyboardEvent) => {
    const step = reduced.matches ? 0.1 : 0.06
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      Escape: [0, 0],
    }
    const d = keys[ev.key]
    if (!d) return
    ev.preventDefault()
    if (ev.key === 'Escape') setShift([0, 0])
    else setShift([shift[0] + d[0], shift[1] + d[1]])
  }

  window.addEventListener('poincare-site-theme', draw)
  reduced.addEventListener('change', draw)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('keydown', onKeyDown)
  draw()

  return {
    destroy() {
      window.removeEventListener('poincare-site-theme', draw)
      reduced.removeEventListener('change', draw)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('keydown', onKeyDown)
    },
  }
}

export function mountTechIllustration(
  kind: string,
  canvas: HTMLCanvasElement,
  root: HTMLElement,
): TechIllustrationHandle {
  canvas.dataset.techMounted = 'true'
  root.dataset.techIllustrationReady = 'true'
  switch (kind) {
    case 'euclidean-vs-hyperbolic-growth':
      return mountGrowth(canvas)
    case 'poincare-geodesics':
      return mountGeodesics(canvas)
    case 'hyperbolic-models':
      return mountModels(canvas)
    default:
      return { destroy() {} }
  }
}

export function bootTechIllustrations(): TechIllustrationHandle {
  const handles: TechIllustrationHandle[] = []
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('[data-tech-canvas]:not([data-tech-mounted])')) {
    const fig = canvas.closest('[data-tech-figure]')
    const kind = fig?.getAttribute('data-tech-figure')
    if (!kind || !(fig instanceof HTMLElement)) continue
    handles.push(mountTechIllustration(kind, canvas, fig))
  }
  return {
    destroy() {
      handles.forEach((h) => h.destroy())
    },
  }
}