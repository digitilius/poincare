import type { NodeShape, PoincareThemeName, PoincareViewOptions } from '@digitilius/poincare'

export interface PlaygroundSnippetState {
  theme: PoincareThemeName
  view: PoincareViewOptions
  initialFocus: string
  sessionRootId: string
  hubDegreeThreshold: number
  includeSpringHubLang: boolean
  nodeShape: NodeShape
  nodeFill: string
  edgeColor: string
  semanticZoomEnabled: boolean
  restrictToSessionComponent?: boolean
}

export function buildPlaygroundInitSnippet(state: PlaygroundSnippetState): string {
  const hubPolicyLines = [
    '    hubPolicy: {',
    '      isHub({ node, undirectedDegree }) {',
    ...(state.includeSpringHubLang
      ? ["        if (node.id.startsWith('org.springframework.lang.')) return true"]
      : []),
    `        return undirectedDegree >= ${state.hubDegreeThreshold}`,
    '      },',
    '    },',
  ]
  const mountLines = [
    '  mount: {',
    `    sessionRootId: ${JSON.stringify(state.sessionRootId)},`,
    ...hubPolicyLines,
    ...(state.restrictToSessionComponent ? ['    restrictToSessionComponent: true,'] : []),
    '  },',
  ]
  const styleLines = [
    '  style: {',
    '    nodes: {',
    `      shape: ${JSON.stringify(state.nodeShape)},`,
    `      fill: ${JSON.stringify(state.nodeFill)},`,
    '      strokeWidth: 0.002,',
    '    },',
    '    edges: {',
    `      stroke: ${JSON.stringify(state.edgeColor)},`,
    '      width: 0.006,',
    '    },',
    '    semanticZoom: {',
    `      enabled: ${state.semanticZoomEnabled},`,
    '    },',
    '  },',
  ]
  return [
    "import '@digitilius/poincare/style.css'",
    "import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'",
    '',
    'const graph: PoincareGraphInput = { /* nodes, edges */ }',
    '',
    'const viewer = new PoincareViewer({',
    "  container: document.getElementById('disk')!,",
    '  graph,',
    `  initialFocus: ${JSON.stringify(state.initialFocus)},`,
    ...mountLines,
    '  view: {',
    `    edges: ${JSON.stringify(state.view.edges)},`,
    `    labels: ${JSON.stringify(state.view.labels)},`,
    `    nodes: ${JSON.stringify(state.view.nodes)},`,
    `    hubs: ${JSON.stringify(state.view.hubs)},`,
    '  },',
    `  theme: ${JSON.stringify(state.theme)},`,
    ...styleLines,
    '  width: 720,',
    '  height: 660,',
    '})',
    '',
    'await viewer.ready',
    '// viewer.destroy() before removing the container.',
  ].join('\n')
}