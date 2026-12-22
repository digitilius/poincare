export const SITE_ORIGIN = 'https://poincare.digitilius.online'
export const SITE_NAME = 'Digitilius Poincaré'
export const SITE_SLOGAN = 'Explore beyond the focus.'
export const SITE_DESCRIPTION =
  'A hyperbolic visualization library for exploring complex information spaces.'

export const THEME_STORAGE_KEY = 'poincare-site-theme'

export type SiteTheme = 'light' | 'dark'

export function resolveSiteTheme(stored: string | null, prefersDark: boolean): SiteTheme {
  if (stored === 'light' || stored === 'dark') return stored
  return prefersDark ? 'dark' : 'light'
}