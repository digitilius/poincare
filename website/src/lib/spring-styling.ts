import type {
  EdgeStyleFn,
  NodeShape,
  NodeStyleFn,
  PoincareEdge,
  PoincareNode,
} from '@digitilius/poincare'

function packageSegment(id: string): string {
  const parts = id.split('.')
  if (parts.length < 3) return 'core'
  if (parts[2] === 'context') return 'context'
  if (parts[2] === 'beans') return 'beans'
  if (parts[2] === 'core') return 'core'
  if (parts[2] === 'web') return 'web'
  if (parts[2] === 'aop') return 'aop'
  return parts[2] ?? 'other'
}

const PKG_FILL: Record<string, string> = {
  context: '#2b4c7e',
  beans: '#1f6f4a',
  core: '#5c3d7a',
  web: '#8b4513',
  aop: '#6b4226',
  other: '#3a3f4b',
}

const PKG_SHAPE: Record<string, NodeShape> = {
  context: 'rounded-rect',
  beans: 'square',
  core: 'diamond',
  web: 'triangle',
  aop: 'circle',
}

export const springNodeStyle: NodeStyleFn = (node: PoincareNode) => {
  const seg = packageSegment(node.id)
  return {
    fill: PKG_FILL[seg] ?? PKG_FILL.other,
    shape: PKG_SHAPE[seg] ?? 'circle',
    stroke: '#c9d1d9',
    strokeWidth: 0.002,
  }
}

export const springEdgeStyle: EdgeStyleFn = (edge: PoincareEdge, ctx) => {
  if (ctx.isMutualWithFocus) {
    return { stroke: '#ffa94d', width: 0.007, arrowEnd: false, arrowStart: false }
  }
  if (ctx.isIncomingToFocus) {
    return { stroke: '#69db7c', width: 0.006, arrowEnd: false, arrowStart: false, dashArray: '' }
  }
  if (ctx.isOutgoingFromFocus) {
    return { stroke: '#74c0fc', width: 0.006, arrowEnd: false, arrowStart: false, dashArray: '0.014 0.01' }
  }
  if (ctx.isTreeEdge) {
    return { opacity: 0.35 }
  }
  void edge
  return {}
}