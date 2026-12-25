export interface DocsNavItem {
  href: string
  label: string
}

export const DOCS_SIDEBAR: DocsNavItem[] = [
  { href: '/docs/', label: 'Overview' },
  { href: '/docs/getting-started/', label: 'Getting Started' },
  { href: '/docs/concepts/', label: 'Concepts' },
  { href: '/docs/api/', label: 'API Reference' },
  { href: '/docs/examples/', label: 'Examples' },
  { href: '/licensing/', label: 'Licensing' },
]

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname
}

export function docsNavActive(pathname: string, href: string): boolean {
  const path = normalizePath(pathname)
  const link = normalizePath(href)
  if (link === '/docs') return path === '/docs'
  if (link === '/licensing') return path === '/licensing'
  return path === link || path.startsWith(`${link}/`)
}