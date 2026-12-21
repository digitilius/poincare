import { PoincareError } from '../errors.js'
import { containsUnsafeStyleSubstring, isSafeCssColor, sanitizeColor } from './colors.js'
import { LIBRARY_DEFAULT_STYLE } from './defaults.js'
import { sanitizeImageUrl } from './image-url.js'
import type { PoincareStyleConfig, PoincareThemeName } from './types.js'

const THEMES: PoincareThemeName[] = ['light', 'dark', 'classic', 'minimal']

const SAFE = LIBRARY_DEFAULT_STYLE

export function assertThemeName(theme: string): asserts theme is PoincareThemeName {
  if (!THEMES.includes(theme as PoincareThemeName)) {
    throw new PoincareError('STYLE_INVALID', `Unknown theme: ${theme}`)
  }
}

const FONT_UNSAFE = /[;{}]|url\s*\(/i

export function sanitizeFontFamily(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.trim() || FONT_UNSAFE.test(value)) return fallback
  return value.trim().slice(0, 200)
}

function walkRejectUnsafeValues(obj: unknown): void {
  if (typeof obj === 'string') {
    if (containsUnsafeStyleSubstring(obj)) throw new PoincareError('STYLE_INVALID', 'Unsafe style value')
    return
  }
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (const v of obj) walkRejectUnsafeValues(v)
    return
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof v === 'string') {
      if (containsUnsafeStyleSubstring(v)) throw new PoincareError('STYLE_INVALID', 'Unsafe style value')
      if (k === 'image') sanitizeImageUrl(v, true)
      if (/color|fill|stroke|background|halo|gradient/i.test(k) && !isSafeCssColor(v)) {
        throw new PoincareError('STYLE_INVALID', `Invalid color: ${k}`)
      }
    } else {
      walkRejectUnsafeValues(v)
    }
  }
}

function sanitizeNodeStates(style: PoincareStyleConfig): void {
  for (const key of Object.keys(style.nodes.states) as (keyof typeof style.nodes.states)[]) {
    const st = style.nodes.states[key]
    if (st.fill) st.fill = sanitizeColor(st.fill, style.nodes.fill)
    if (st.stroke) st.stroke = sanitizeColor(st.stroke, style.nodes.stroke)
    if (st.haloColor) st.haloColor = sanitizeColor(st.haloColor, style.nodes.haloColor)
  }
}

function sanitizeEdgeStates(style: PoincareStyleConfig): void {
  const patchEdge = (o: { stroke?: string }) => {
    if (o.stroke) o.stroke = sanitizeColor(o.stroke, style.edges.stroke)
  }
  patchEdge(style.edges.tree)
  patchEdge(style.edges.nonTree)
  patchEdge(style.edges.incoming)
  patchEdge(style.edges.outgoing)
  patchEdge(style.edges.mutual)
  for (const key of Object.keys(style.edges.states) as (keyof typeof style.edges.states)[]) {
    patchEdge(style.edges.states[key])
  }
}

function sanitizeLabelStates(style: PoincareStyleConfig): void {
  for (const key of Object.keys(style.labels.states) as (keyof typeof style.labels.states)[]) {
    const st = style.labels.states[key]
    if (st.color) st.color = sanitizeColor(st.color, style.labels.color)
    if (st.background) st.background = sanitizeColor(st.background, style.labels.color)
  }
}

export function sanitizeResolvedStyle(style: PoincareStyleConfig): PoincareStyleConfig {
  const s = structuredClone(style)
  s.disk.background = sanitizeColor(s.disk.background, SAFE.disk.background)
  s.disk.borderColor = sanitizeColor(s.disk.borderColor, SAFE.disk.borderColor)
  if (s.disk.backgroundGradient !== null) {
    s.disk.backgroundGradient = isSafeCssColor(s.disk.backgroundGradient) ? s.disk.backgroundGradient! : null
  }
  s.nodes.fill = sanitizeColor(s.nodes.fill, SAFE.nodes.fill)
  s.nodes.stroke = sanitizeColor(s.nodes.stroke, SAFE.nodes.stroke)
  s.nodes.haloColor = sanitizeColor(s.nodes.haloColor, 'transparent')
  if (s.nodes.image) s.nodes.image = sanitizeImageUrl(s.nodes.image, true)
  if (typeof s.nodes.renderer !== 'string' || !s.nodes.renderer.trim()) s.nodes.renderer = 'default'
  if (typeof s.edges.renderer !== 'string' || !s.edges.renderer.trim()) s.edges.renderer = 'default'
  s.edges.stroke = sanitizeColor(s.edges.stroke, SAFE.edges.stroke)
  s.labels.color = sanitizeColor(s.labels.color, SAFE.labels.color)
  s.labels.fontFamily = sanitizeFontFamily(s.labels.fontFamily, SAFE.labels.fontFamily)
  if (s.labels.background) s.labels.background = sanitizeColor(s.labels.background, s.labels.color)
  sanitizeNodeStates(s)
  sanitizeEdgeStates(s)
  sanitizeLabelStates(s)
  for (const rule of s.rules.nodes) {
    if (rule.style.fill) rule.style.fill = sanitizeColor(rule.style.fill, s.nodes.fill)
    if (rule.style.stroke) rule.style.stroke = sanitizeColor(rule.style.stroke, s.nodes.stroke)
  }
  for (const rule of s.rules.edges) {
    if (rule.style.stroke) rule.style.stroke = sanitizeColor(rule.style.stroke, s.edges.stroke)
  }
  return s
}

export function rejectUnsafeStyleInput(style: PoincareStyleConfig): void {
  walkRejectUnsafeValues(style)
}