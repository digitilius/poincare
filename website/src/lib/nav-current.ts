/** Normalize pathname/href for main nav active-state matching (trailing-slash agnostic). */
export function normalizeNavPath(pathname: string): string {
  if (pathname === '/') return '/'
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname
}

export function navCurrent(pathname: string, href: string): 'page' | undefined {
  const path = normalizeNavPath(pathname)
  const link = normalizeNavPath(href)
  if (link === '/') return path === '/' ? 'page' : undefined
  return path === link || path.startsWith(`${link}/`) ? 'page' : undefined
}