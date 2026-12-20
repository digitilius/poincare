import type { ResolvedNodePaint, NodeShape } from '../style/types.js'
import { scopedId } from '../instance/svg-ids.js'

const SVG = 'http://www.w3.org/2000/svg'

export interface NodeOverlayEntry {
  graphId: string
  paint: ResolvedNodePaint
  cx: number
  cy: number
}

export class NodeShapeOverlay {
  private group: SVGGElement | null = null
  private byId = new Map<string, { halo: SVGElement; shape: SVGElement }>()

  ensure(svg: SVGSVGElement, instanceId: string): void {
    const id = scopedId(instanceId, 'node-shapes')
    let g = svg.querySelector(`#${CSS.escape(id)}`) as SVGGElement | null
    if (!g) {
      g = document.createElementNS(SVG, 'g')
      g.setAttribute('id', id)
      g.setAttribute('class', 'poincare-node-shapes')
      g.setAttribute('pointer-events', 'none')
      svg.appendChild(g)
    }
    this.group = g
  }

  clear(): void {
    if (!this.group) return
    this.group.replaceChildren()
    this.byId.clear()
  }

  upsert(entry: NodeOverlayEntry): void {
    if (!this.group) return
    const { graphId, paint, cx, cy } = entry
    if (!paint.visible) {
      this.byId.get(graphId)?.halo.remove()
      this.byId.get(graphId)?.shape.remove()
      this.byId.delete(graphId)
      return
    }
    let pair = this.byId.get(graphId)
    if (!pair) {
      const halo = document.createElementNS(SVG, paint.shape === 'circle' ? 'circle' : 'path')
      const shape = document.createElementNS(SVG, paint.shape === 'circle' ? 'circle' : 'path')
      halo.setAttribute('class', 'poincare-node-halo')
      shape.setAttribute('class', 'poincare-node-shape')
      this.group.appendChild(halo)
      this.group.appendChild(shape)
      pair = { halo, shape }
      this.byId.set(graphId, pair)
    }
    const r = Math.max(0.5, paint.screenRadiusPx)
    applyShape(pair.halo, paint.shape, cx, cy, r + paint.haloWidth, paint.haloColor, paint.haloWidth > 0 ? 0.35 : 0)
    applyShape(pair.shape, paint.shape, cx, cy, r, paint.fill, paint.opacity, paint.stroke, paint.strokeWidth)
  }

  destroy(): void {
    this.group?.remove()
    this.group = null
    this.byId.clear()
  }
}

function applyShape(
  el: SVGElement,
  shape: NodeShape,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  opacity: number,
  stroke?: string,
  strokeWidth?: number,
): void {
  if (shape === 'circle' && el.tagName === 'circle') {
    el.setAttribute('cx', String(cx))
    el.setAttribute('cy', String(cy))
    el.setAttribute('r', String(r))
  } else {
    const path = pathForShape(shape, cx, cy, r)
    el.setAttribute('d', path)
  }
  el.setAttribute('fill', fill)
  el.setAttribute('fill-opacity', String(opacity))
  if (stroke && strokeWidth && strokeWidth > 0) {
    el.setAttribute('stroke', stroke)
    el.setAttribute('stroke-width', String(strokeWidth))
  } else {
    el.removeAttribute('stroke')
    el.removeAttribute('stroke-width')
  }
}

function pathForShape(shape: NodeShape, cx: number, cy: number, r: number): string {
  switch (shape) {
    case 'square': {
      return `M ${cx - r} ${cy - r} H ${cx + r} V ${cy + r} H ${cx - r} Z`
    }
    case 'diamond': {
      return `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`
    }
    case 'triangle': {
      return `M ${cx} ${cy - r} L ${cx + r} ${cy + r * 0.9} L ${cx - r} ${cy + r * 0.9} Z`
    }
    case 'rounded-rect': {
      const w = r * 1.4
      const h = r * 1.1
      const rx = r * 0.35
      const x = cx - w
      const y = cy - h
      return `M ${x + rx} ${y} H ${x + 2 * w - rx} Q ${x + 2 * w} ${y} ${x + 2 * w} ${y + rx} V ${y + 2 * h - rx} Q ${x + 2 * w} ${y + 2 * h} ${x + 2 * w - rx} ${y + 2 * h} H ${x + rx} Q ${x} ${y + 2 * h} ${x} ${y + 2 * h - rx} V ${y + rx} Q ${x} ${y} ${x + rx} ${y} Z`
    }
    default:
      return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`
  }
}