const REF_ATTRS = ['fill', 'stroke', 'clip-path', 'mask', 'filter', 'marker-start', 'marker-mid', 'marker-end', 'href', 'xlink:href'] as const

export function prefixSvgIds(svg: SVGSVGElement, prefix: string): void {
  const idMap = new Map<string, string>()
  for (const el of svg.querySelectorAll('[id]')) {
    const oldId = el.getAttribute('id')
    if (!oldId || oldId.startsWith(prefix)) continue
    const next = `${prefix}-${oldId}`
    idMap.set(oldId, next)
    el.setAttribute('id', next)
  }
  const rewrite = (value: string): string => {
    let v = value.replace(/url\(#([^)]+)\)/g, (_, id: string) => {
      const mapped = idMap.get(id)
      return mapped ? `url(#${mapped})` : `url(#${prefix}-${id})`
    })
    v = v.replace(/(^|["'\s])#([A-Za-z_][\w:.-]*)/g, (_m, lead, id: string) => {
      if (idMap.has(id)) return `${lead}#${idMap.get(id)}`
      return `${lead}#${prefix}-${id}`
    })
    return v
  }

  for (const el of svg.querySelectorAll('*')) {
    for (const attr of REF_ATTRS) {
      const v = el.getAttribute(attr)
      if (!v) continue
      if (v.includes('url(#') || v.startsWith('#') || v.includes(' href="#')) el.setAttribute(attr, rewrite(v))
      else if (attr === 'href' || attr === 'xlink:href') el.setAttribute(attr, rewrite(v))
    }
    const style = el.getAttribute('style')
    if (style && (style.includes('url(#') || style.includes('#'))) el.setAttribute('style', rewrite(style))
  }
}

export function scopedId(instanceId: string, local: string): string {
  return `${instanceId}-${local}`
}

export function graphEdgesSelector(instanceId: string): string {
  return `#${scopedId(instanceId, 'graph-edges')}`
}

export function nodesLayerSelector(instanceId: string): string {
  return `#${scopedId(instanceId, 'nodes')}`
}