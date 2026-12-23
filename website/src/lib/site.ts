export const SITE_ORIGIN = 'https://poincare.digitilius.online'
export const SITE_NAME = 'Digitilius Poincaré'

/** Path for canonical / og:url — matches @astrojs/sitemap trailing slashes on directory routes. */
export function canonicalPath(pathname: string): string {
  if (pathname === '/' || pathname === '') return '/'
  return pathname.endsWith('/') ? pathname : `${pathname}/`
}

export function canonicalUrl(pathname: string): string {
  return new URL(canonicalPath(pathname), SITE_ORIGIN).href
}
export const SITE_SLOGAN = 'Explore beyond the focus.'
export const SITE_DESCRIPTION =
  'A hyperbolic visualization library for exploring complex information spaces.'

export const THEME_STORAGE_KEY = 'poincare-site-theme'

export type SiteTheme = 'light' | 'dark'

export function resolveSiteTheme(stored: string | null, prefersDark: boolean): SiteTheme {
  if (stored === 'light' || stored === 'dark') return stored
  return prefersDark ? 'dark' : 'light'
}