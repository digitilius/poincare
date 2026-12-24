import treeMeta from '../../public/data/tree-of-life.meta.json'
import springMeta from '../../public/data/spring-framework.meta.json'
import movieMeta from '../../public/data/movie-universe.meta.json'
import formula1Meta from '../../public/data/formula-1.meta.json'
import aiModelsMeta from '../../public/data/ai-models.meta.json'

export type DemoSlug =
  | 'tree-of-life'
  | 'code-explorer'
  | 'movie-universe'
  | 'formula-1'
  | 'ai-models'

export interface DatasetLicense {
  id: string
  name: string
  url: string
}

export interface GalleryDatasetMeta {
  id: string
  title: string
  sourceName: string
  sourceUrl: string
  license: DatasetLicense
  retrievalDate: string
  nodeCount: number
  edgeCount: number
}

export interface GalleryDemo {
  slug: DemoSlug
  title: string
  description: string
  tags: string[]
  graphPath: string
  metaPath: string
  meta: GalleryDatasetMeta & Record<string, unknown>
  initialFocus: string
  sessionRootId: string
  restrictToSessionComponent?: boolean
  initialFocusNote?: string
  heuristicNote?: string
}

const demos: GalleryDemo[] = [
  {
    slug: 'tree-of-life',
    title: 'Tree of Life',
    description:
      'Navigate a real Open Tree of Life taxonomy slice with clade coloring and semantic zoom — not the library’s 23-node fixture.',
    tags: ['hierarchy', 'taxonomy', 'CC0'],
    graphPath: '/data/tree-of-life.graph.json',
    metaPath: '/data/tree-of-life.meta.json',
    meta: treeMeta as GalleryDatasetMeta & Record<string, unknown>,
    initialFocus: (treeMeta as { initialFocus?: string }).initialFocus ?? 'ott:life',
    sessionRootId: (treeMeta as { sessionRootId?: string }).sessionRootId ?? 'ott:life',
  },
  {
    slug: 'code-explorer',
    title: 'Code Explorer',
    description:
      'Spring Framework v7.1.1 class-level dependency graph with package styling and H4 hub filtering.',
    tags: ['graph', 'dependencies', 'Apache-2.0'],
    graphPath: '/data/spring-framework.graph.json',
    metaPath: '/data/spring-framework.meta.json',
    meta: springMeta as GalleryDatasetMeta & Record<string, unknown>,
    initialFocus: springMeta.sessionRootId,
    sessionRootId: springMeta.sessionRootId,
    restrictToSessionComponent: true,
    heuristicNote:
      'Heuristic class-level dependency graph (imports + capitalized identifiers; not full Java type analysis or a runtime call graph).',
  },
  {
    slug: 'movie-universe',
    title: 'Movie Universe',
    description:
      'Curated Wikidata slice of notable films, directors, and cast — heterogeneous graph with type filters.',
    tags: ['heterogeneous', 'Wikidata', 'CC0'],
    graphPath: '/data/movie-universe.graph.json',
    metaPath: '/data/movie-universe.meta.json',
    meta: movieMeta as GalleryDatasetMeta & Record<string, unknown>,
    initialFocus: movieMeta.initialFocus,
    sessionRootId: movieMeta.initialFocus,
    restrictToSessionComponent: true,
    initialFocusNote: movieMeta.initialFocusNote,
  },
  {
    slug: 'formula-1',
    title: 'Formula 1',
    description:
      'F1DB slice of world-championship drivers, their teams, constructor lineage, and tenure edges — filter by era and layers.',
    tags: ['heterogeneous', 'F1DB', 'CC-BY-4.0'],
    graphPath: '/data/formula-1.graph.json',
    metaPath: '/data/formula-1.meta.json',
    meta: formula1Meta as GalleryDatasetMeta & Record<string, unknown>,
    initialFocus: formula1Meta.initialFocus,
    sessionRootId: formula1Meta.sessionRootId,
    restrictToSessionComponent: true,
    initialFocusNote: formula1Meta.initialFocusNote,
  },
  {
    slug: 'ai-models',
    title: 'AI Models Universe',
    description:
      'OpenRouter catalog slice — provider hubs, model dots, and capability layers with open-weight filters; flat conformal disk with semantic zoom.',
    tags: ['heterogeneous', 'OpenRouter', 'Facts'],
    graphPath: '/data/ai-models.graph.json',
    metaPath: '/data/ai-models.meta.json',
    meta: aiModelsMeta as GalleryDatasetMeta & Record<string, unknown>,
    initialFocus: aiModelsMeta.initialFocus,
    sessionRootId: aiModelsMeta.sessionRootId,
    restrictToSessionComponent: true,
    initialFocusNote: aiModelsMeta.initialFocusNote,
  },
]

export const GALLERY_DEMOS = demos

export function getDemoBySlug(slug: string): GalleryDemo | undefined {
  return demos.find((d) => d.slug === slug)
}

export function galleryStaticPaths() {
  return demos.map((d) => ({ params: { slug: d.slug } }))
}