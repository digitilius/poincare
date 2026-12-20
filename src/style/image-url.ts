import { PoincareError } from '../errors.js'

const RASTER_DATA_URI =
  /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/i

const BLOCKED_PREFIX = /^(javascript:|http:|blob:|file:)/i

/** Validate image URLs for node `image` styles. `strict` throws STYLE_INVALID; otherwise returns null. */
export function sanitizeImageUrl(value: unknown, strict = false): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Invalid image URL')
    return null
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  if (BLOCKED_PREFIX.test(trimmed)) {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Unsafe image URL')
    return null
  }
  if (/^data:image\/svg\+xml/i.test(trimmed)) {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Unsafe image URL')
    return null
  }
  if (trimmed.toLowerCase().startsWith('https://')) return trimmed
  if (RASTER_DATA_URI.test(trimmed)) return trimmed
  if (strict) throw new PoincareError('STYLE_INVALID', 'Unsafe image URL')
  return null
}

export function sanitizeIconGlyph(value: unknown, strict = false): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Invalid icon')
    return null
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > 8) {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Invalid icon')
    return null
  }
  if (/[<>&]/.test(trimmed)) {
    if (strict) throw new PoincareError('STYLE_INVALID', 'Invalid icon')
    return null
  }
  return trimmed
}