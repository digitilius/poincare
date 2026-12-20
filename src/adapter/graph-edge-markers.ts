import { scopedId } from '../instance/svg-ids.js'

const SVG = 'http://www.w3.org/2000/svg'

export function ensureGraphEdgeMarkers(svg: SVGSVGElement, instanceId: string, stroke = '#888888'): void {
  let defs = svg.querySelector('defs')
  if (!defs) {
    defs = document.createElementNS(SVG, 'defs')
    svg.insertBefore(defs, svg.firstChild)
  }
  const arrowId = scopedId(instanceId, 'graph-edge-arrow')
  const arrowLgId = scopedId(instanceId, 'graph-edge-arrow-lg')
  const addMarker = (id: string, scale: number) => {
    const old = defs!.querySelector(`#${CSS.escape(id)}`)
    old?.remove()
    const m = document.createElementNS(SVG, 'marker')
    m.setAttribute('id', id)
    m.setAttribute('viewBox', '0 0 10 10')
    m.setAttribute('refX', '9')
    m.setAttribute('refY', '5')
    m.setAttribute('markerWidth', String(scale))
    m.setAttribute('markerHeight', String(scale))
    m.setAttribute('orient', 'auto-start-reverse')
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z')
    path.setAttribute('fill', stroke)
    m.appendChild(path)
    defs!.appendChild(m)
  }
  addMarker(arrowId, 8)
  addMarker(arrowLgId, 11)
}

export function arrowMarkerUrl(instanceId: string, size: number, _stroke?: string): string {
  const id = size > 9 ? scopedId(instanceId, 'graph-edge-arrow-lg') : scopedId(instanceId, 'graph-edge-arrow')
  return `url(#${id})`
}