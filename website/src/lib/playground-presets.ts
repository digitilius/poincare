export type PlaygroundPresetId =
  | 'hero'
  | 'hierarchy'
  | 'tree-of-life'
  | 'movie-universe'
  | 'spring'

export interface PlaygroundPreset {
  id: PlaygroundPresetId
  label: string
  graphPath: string
  initialFocus: string
  sessionRootId: string
  restrictToSessionComponent?: boolean
  large?: boolean
  defaultHubDegree: number
  springHubLang?: boolean
  springPackageStyles?: boolean
}

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'hero',
    label: 'Hero — Information Space',
    graphPath: '/data/hero-information-space.graph.json',
    initialFocus: 'info-space',
    sessionRootId: 'info-space',
    defaultHubDegree: 150,
  },
  {
    id: 'hierarchy',
    label: 'Hierarchy Sample',
    graphPath: '/data/playground-hierarchy.graph.json',
    initialFocus: 'root',
    sessionRootId: 'root',
    defaultHubDegree: 150,
  },
  {
    id: 'tree-of-life',
    label: 'Tree of Life',
    graphPath: '/data/tree-of-life.graph.json',
    initialFocus: 'ott:life',
    sessionRootId: 'ott:life',
    defaultHubDegree: 150,
  },
  {
    id: 'movie-universe',
    label: 'Movie Universe',
    graphPath: '/data/movie-universe.graph.json',
    initialFocus: 'movie:Q117085614',
    sessionRootId: 'movie:Q117085614',
    restrictToSessionComponent: true,
    defaultHubDegree: 150,
  },
  {
    id: 'spring',
    label: 'Spring Framework v7.1.1 (large ~2.7 MB)',
    graphPath: '/data/spring-framework.graph.json',
    initialFocus: 'org.springframework.context.support.AbstractApplicationContext',
    sessionRootId: 'org.springframework.context.support.AbstractApplicationContext',
    restrictToSessionComponent: true,
    large: true,
    defaultHubDegree: 150,
    springHubLang: true,
    springPackageStyles: true,
  },
]

export function getPresetById(id: string): PlaygroundPreset | undefined {
  return PLAYGROUND_PRESETS.find((p) => p.id === id)
}