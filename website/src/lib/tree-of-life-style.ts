import type { PoincareNode, PoincareStyleInput } from '@digitilius/poincare'

export function cladeColor(clade: string): string {
  switch (clade) {
    case 'animalia':
      return '#e67e22'
    case 'plants':
      return '#27ae60'
    case 'fungi':
      return '#9b59b6'
    case 'bacteria':
      return '#3498db'
    case 'archaea':
      return '#16a085'
    default:
      return '#95a5a6'
  }
}

export function cladeOf(node: PoincareNode): string {
  const m = node.metadata as { clade?: string } | undefined
  return m?.clade ?? 'root'
}

export const treeOfLifeBaseStyle: PoincareStyleInput = {
  semanticZoom: {
    enabled: true,
    metric: 'diskRadius',
    detailedThreshold: 0.28,
    nearThreshold: 0.62,
    hysteresis: 0.04,
    levels: {
      peripheral: { labels: { visible: false, maxChars: 10 }, nodes: { imageVisible: false } },
      near: { labels: { visible: true, maxChars: 18 }, nodes: { imageVisible: false } },
      detailed: { labels: { visible: true, maxChars: 36 }, nodes: { imageVisible: false, radius: 0.028 } },
    },
  },
  rules: {
    nodes: [
      {
        match: { metadataKey: 'clade', metadataValue: 'animalia' },
        style: { fill: '#3d2814', stroke: '#e67e22' },
      },
      {
        match: { metadataKey: 'clade', metadataValue: 'plants' },
        style: { fill: '#14281a', stroke: '#27ae60' },
      },
      {
        match: { metadataKey: 'clade', metadataValue: 'fungi' },
        style: { fill: '#281428', stroke: '#9b59b6' },
      },
      {
        match: { metadataKey: 'clade', metadataValue: 'bacteria' },
        style: { fill: '#142838', stroke: '#3498db' },
      },
      {
        match: { metadataKey: 'clade', metadataValue: 'archaea' },
        style: { fill: '#142828', stroke: '#16a085' },
      },
    ],
    edges: [],
  },
}