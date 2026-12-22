export interface DocsNavItem {
  href: string
  label: string
}

export const DOCS_SIDEBAR: DocsNavItem[] = [
  { href: '/docs', label: 'Overview' },
  { href: '/docs/getting-started', label: 'Getting Started' },
  { href: '/docs/concepts', label: 'Concepts' },
  { href: '/docs/api', label: 'API Reference' },
  { href: '/docs/examples', label: 'Examples' },
  { href: '/licensing', label: 'Licensing' },
]

export function docsNavActive(pathname: string, href: string): boolean {
  if (href === '/docs') return pathname === '/docs' || pathname === '/docs/'
  if (href === '/licensing') return pathname === '/licensing'
  return pathname === href || pathname.startsWith(`${href}/`)
}