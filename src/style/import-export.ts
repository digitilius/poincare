import { PoincareError } from '../errors.js'
import { assertSafeJsonKeys, isSafeCssColor } from './colors.js'
import { applyUserStyle } from './merge.js'
import { validateSemanticZoomResolved } from './semantic-zoom-validate.js'
import { assertThemeName, rejectUnsafeStyleInput, sanitizeResolvedStyle } from './sanitize.js'
import { DEFAULT_THEME, themeStyle } from './themes.js'
import type { PoincareStyleConfig, PoincareStyleInput, PoincareThemeName, StyleExportDocument } from './types.js'

const CURRENT_VERSION = 1

function walkValidateColors(obj: unknown): void {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (const v of obj) walkValidateColors(v)
    return
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof v === 'string' && /color|fill|stroke|background|halo/i.test(k)) {
      if (!isSafeCssColor(v)) throw new PoincareError('STYLE_INVALID', `Invalid color: ${k}`)
    } else {
      walkValidateColors(v)
    }
  }
}

export function exportStyleJson(theme: PoincareThemeName, style: PoincareStyleConfig, hasFunctions: boolean): string {
  const doc: StyleExportDocument = {
    version: CURRENT_VERSION,
    theme,
    style: structuredClone(style),
  }
  if (hasFunctions) doc.functionsOmitted = true
  return JSON.stringify(doc, null, 2)
}

export function parseImportStyle(
  json: string,
  themeFallback: PoincareThemeName,
): { theme: PoincareThemeName; style: PoincareStyleConfig } {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new PoincareError('STYLE_INVALID', 'JSON parse failed')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new PoincareError('STYLE_INVALID', 'Root must be object')
  }
  try {
    assertSafeJsonKeys(parsed)
  } catch (e) {
    throw new PoincareError('STYLE_INVALID', e instanceof Error ? e.message : 'unsafe json')
  }
  const doc = parsed as StyleExportDocument & { style?: PoincareStyleInput }
  const version = (doc as { version?: unknown }).version
  if (version !== CURRENT_VERSION) {
    if (version === undefined) {
      throw new PoincareError('STYLE_INVALID', 'Missing or unsupported "version" field (expected 1)')
    }
    throw new PoincareError('STYLE_INVALID', `Unsupported version ${String(version)} (expected ${CURRENT_VERSION})`)
  }
  for (const key of Object.keys(parsed as Record<string, unknown>)) {
    if (key === 'version' || key === 'theme' || key === 'style' || key === 'functionsOmitted') continue
    throw new PoincareError('STYLE_INVALID', `Unknown top-level key: ${key}`)
  }
  const themeRaw = (doc.theme as string) || themeFallback || DEFAULT_THEME
  assertThemeName(themeRaw)
  const theme = themeRaw
  const themeBase = themeStyle(theme)
  const merged = applyUserStyle(themeBase, doc.style as PoincareStyleInput)
  rejectUnsafeStyleInput(merged)
  validateSemanticZoomResolved(merged.semanticZoom)
  walkValidateColors(merged)
  return { theme, style: sanitizeResolvedStyle(merged) }
}