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
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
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

function hyperboloidFromPoincare(x: number, y: number): [number, number] {
  const r2 = Math.min(r2fix(x, y), 0.999999)
  const denom = 1 - r2
  const X = (2 * x) / denom
  const Y = (2 * y) / denom
  const Z = (1 + r2) / denom
  const norm = Math.sqrt(X * X + Y * Y + Z * Z)
  const lat = Math.acos(Z / norm)
  const lon = Math.atan2(Y, X)
  return [lon, lat]
}

function mountModels(canvas: HTMLCanvasElement): TechIllustrationHandle {
  const W = 640
  const H = 360
  const ctx = applyDpi(canvas, W, H)
  if (!ctx) return { destroy() {} }

  const triangle: [number, number][] = [
    [0, 0],
    [0.42, 0.05],
    [0.12, 0.38],
  ]

  const drawPanel = (
    x0: number,
    y0: number,
    pw: number,
    ph: number,
    title: string,
    map: (x: number, y: number) => [number, number],
    project: (u: number, v: number, px: number, py: number, R: number) => [number, number],
  ) => {
    const c = readThemeColors()
    const cx = x0 + pw / 2
    const cy = y0 + ph / 2 + 8
    const R = Math.min(pw, ph) * 0.36
    ctx.fillStyle = c.muted
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(title, x0 + pw / 2, y0 + 14)

    ctx.strokeStyle = c.border
    ctx.beginPath()
    ctx.rect(x0 + 8, y0 + 22, pw - 16, ph - 30)
    ctx.stroke()

    ctx.strokeStyle = c.disk
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.stroke()

    ctx.strokeStyle = c.accent
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let i = 0; i < triangle.length; i++) {
      const [x, y] = triangle[i]
      const [u, v] = map(x, y)
      const [px, py] = project(u, v, cx, cy, R)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.lineWidth = 1
  }

  const draw = () => {
    const c = readThemeColors()
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = c.surface
    ctx.fillRect(0, 0, W, H)

    const pw = W / 4 - 4
    const ph = H - 40
    const y0 = 28
    drawPanel(4, y0, pw, ph, 'Poincaré 𝔻', (x, y) => [x, y], (u, v, cx, cy, R) => [cx + u * R, cy + v * R])
    drawPanel(4 + pw, y0, pw, ph, 'Klein', (x, y) => kleinFromPoincare(x, y), (u, v, cx, cy, R) => [
      cx + u * R * 0.95,
      cy + v * R * 0.95,
    ])
    drawPanel(4 + 2 * pw, y0, pw, ph, 'Upper ℍ', (x, y) => upperHalfFromPoincare(x, y), (u, v, cx, cy, R) => {
      const scale = R * 0.45
      return [cx + u * scale, cy + 30 - v * scale * 2]
    })
    drawPanel(4 + 3 * pw, y0, pw, ph, 'Hyperboloid', (x, y) => hyperboloidFromPoincare(x, y), (lon, lat, cx, cy, R) => [
      cx + Math.cos(lon) * Math.sin(lat) * R * 0.9,
      cy + Math.sin(lon) * Math.sin(lat) * R * 0.9,
    ])

    ctx.fillStyle = c.muted
    ctx.font = '12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Explanatory comparison — not Digitilius Poincaré renderer modes', W / 2, H - 8)
  }

  window.addEventListener('poincare-site-theme', draw)
  draw()

  return {
    destroy() {
      window.removeEventListener('poincare-site-theme', draw)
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