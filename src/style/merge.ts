import type { DeepPartial, PoincareStyleConfig, PoincareStyleInput } from './types.js'
import { isSafeCssColor, sanitizeColor } from './colors.js'
import { LIBRARY_DEFAULT_STYLE } from './defaults.js'

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function mergeRecord<T extends Record<string, unknown>>(
  base: T,
  patch: Record<string, unknown> | undefined,
  themeDefault: T,
): T {
  const out = { ...base }
  if (!patch) return out
  for (const key of Object.keys(patch)) {
    const pv = patch[key]
    if (pv === undefined) continue
    if (pv === null) {
      out[key as keyof T] = themeDefault[key as keyof T]
      continue
    }
    const bv = out[key as keyof T]
    if (isPlainObject(bv) && isPlainObject(pv)) {
      const themeSub = (themeDefault[key as keyof T] as Record<string, unknown>) || {}
      out[key as keyof T] = mergeRecord(
        bv as Record<string, unknown>,
        pv,
        themeSub,
      ) as T[keyof T]
    } else {
      out[key as keyof T] = pv as T[keyof T]
    }
  }
  return out
}

export function deepMergeStyle(base: PoincareStyleConfig, patch: DeepPartial<PoincareStyleConfig>): PoincareStyleConfig {
  return mergeRecord(
    base as unknown as Record<string, unknown>,
    patch as Record<string, unknown>,
    base as unknown as Record<string, unknown>,
  ) as unknown as PoincareStyleConfig
}

export function applyUserStyle(
  themeBase: PoincareStyleConfig,
  user: PoincareStyleInput | undefined,
  nullDefaults: PoincareStyleConfig = themeBase,
): PoincareStyleConfig {
  if (!user) return structuredClone(themeBase)
  return mergeRecord(
    structuredClone(themeBase) as unknown as Record<string, unknown>,
    user as Record<string, unknown>,
    nullDefaults as unknown as Record<string, unknown>,
  ) as unknown as PoincareStyleConfig
}

export function sanitizeStyleColors(style: PoincareStyleConfig): PoincareStyleConfig {
  const s = structuredClone(style)
  s.disk.background = sanitizeColor(s.disk.background, '#ffffff')
  s.disk.borderColor = sanitizeColor(s.disk.borderColor, '#cccccc')
  if (s.disk.backgroundGradient !== null) {
    s.disk.backgroundGradient = isSafeCssColor(s.disk.backgroundGradient) ? s.disk.backgroundGradient : null
  }
  const D = LIBRARY_DEFAULT_STYLE
  s.nodes.fill = sanitizeColor(s.nodes.fill, D.nodes.fill)
  s.nodes.stroke = sanitizeColor(s.nodes.stroke, D.nodes.stroke)
  s.nodes.haloColor = sanitizeColor(s.nodes.haloColor, 'transparent')
  s.edges.stroke = sanitizeColor(s.edges.stroke, D.edges.stroke)
  s.labels.color = sanitizeColor(s.labels.color, D.labels.color)
  if (s.labels.background) s.labels.background = sanitizeColor(s.labels.background, s.labels.color)
  return s
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function mergeUserStylePatch(
  current: PoincareStyleInput,
  patch: PoincareStyleInput,
  nullDefaults: PoincareStyleConfig,
): PoincareStyleInput {
  return mergeRecord(
    structuredClone(current) as unknown as Record<string, unknown>,
    patch as Record<string, unknown>,
    nullDefaults as unknown as Record<string, unknown>,
  ) as unknown as PoincareStyleInput
}