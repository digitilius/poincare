const SVG = 'http://www.w3.org/2000/svg'

let measurePath: SVGPathElement | null = null

function pathMeasurer(): SVGPathElement {
  if (!measurePath) {
    measurePath = document.createElementNS(SVG, 'path')
    measurePath.setAttribute('fill', 'none')
    measurePath.setAttribute('visibility', 'hidden')
    measurePath.style.pointerEvents = 'none'
  }
  return measurePath
}

/** Resample `d` between trimStart and trimEnd (SVG length units) into a polyline path. */
export function trimPathPolyline(d: string, trimStart: number, trimEnd: number, segments = 24): string {
  const p = pathMeasurer()
  if (!p.parentElement) document.documentElement.appendChild(p)
  p.setAttribute('d', d)
  const len = p.getTotalLength()
  if (!Number.isFinite(len) || len <= trimStart + trimEnd) return ''
  const inner = len - trimStart - trimEnd
  const steps = Math.max(4, segments)
  const step = inner / steps
  let out = ''
  for (let i = 0; i <= steps; i++) {
    const pt = p.getPointAtLength(trimStart + i * step)
    out += `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(5)} ${pt.y.toFixed(5)}`
  }
  return out
}