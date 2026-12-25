export interface TechnologyNavItem {
  href: string
  label: string
}

export interface TechnologyNavSection {
  section: string
}

export type TechnologySidebarEntry = TechnologyNavItem | TechnologyNavSection

export const TECHNOLOGY_SIDEBAR: TechnologySidebarEntry[] = [
  { href: '/technology/', label: 'Overview' },
  { section: 'Mathematics' },
  { href: '/technology/mathematics/', label: 'Series overview' },
  { href: '/technology/mathematics/why-hyperbolic-geometry/', label: 'Why hyperbolic geometry?' },
  { href: '/technology/mathematics/poincare-disk-model/', label: 'Poincaré disk model' },
  { href: '/technology/mathematics/mobius-transformations/', label: 'Möbius transformations' },
  { href: '/technology/mathematics/hyperbolic-tessellations/', label: 'Hyperbolic tessellations' },
  { href: '/technology/mathematics/models-of-hyperbolic-space/', label: 'Models of hyperbolic space' },
  { href: '/technology/mathematics/trees-graphs-hyperbolic-space/', label: 'Trees, graphs & hyperbolic space' },
  { href: '/technology/algorithms/', label: 'Algorithms' },
  { href: '/technology/history/', label: 'History' },
]

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname
}

export function technologyNavActive(pathname: string, href: string): boolean {
  const path = normalizePath(pathname)
  const link = normalizePath(href)
  if (link === '/technology') return path === '/technology'
  if (link === '/technology/mathematics') return path === '/technology/mathematics'
  return path === link || path.startsWith(`${link}/`)
}