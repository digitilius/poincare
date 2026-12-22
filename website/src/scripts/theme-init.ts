import { THEME_STORAGE_KEY, type SiteTheme } from '../lib/site'

export function getSiteTheme(): SiteTheme {
  const root = document.documentElement
  const stored = localStorage.getItem(THEME_STORAGE_KEY)
  const attr = root.getAttribute('data-theme')
  if (stored === 'light' || stored === 'dark') return stored
  if (attr === 'light' || attr === 'dark') return attr
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function setSiteTheme(theme: SiteTheme) {
  document.documentElement.setAttribute('data-theme', theme)
  localStorage.setItem(THEME_STORAGE_KEY, theme)
  window.dispatchEvent(new CustomEvent('poincare-site-theme', { detail: { theme } }))
}

export function mapSiteThemeToViewer(theme: SiteTheme): 'light' | 'dark' | 'classic' {
  return theme === 'dark' ? 'dark' : 'light'
}

export function mountThemeToggle(button: HTMLButtonElement) {
  const sync = () => {
    const theme = getSiteTheme()
    button.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode'
    button.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false')
  }
  sync()
  button.addEventListener('click', () => {
    const next: SiteTheme = getSiteTheme() === 'dark' ? 'light' : 'dark'
    setSiteTheme(next)
    sync()
  })
}