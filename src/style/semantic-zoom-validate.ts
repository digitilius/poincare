import { PoincareError } from '../errors.js'
import { LIBRARY_DEFAULT_STYLE } from './defaults.js'
import type { SemanticZoomMetric, SemanticZoomStyle } from './types.js'

const METRICS: SemanticZoomMetric[] = ['diskRadius', 'hyperbolicDistance', 'screenRadiusPx', 'graphDistance']

function assertFinite(name: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new PoincareError('STYLE_INVALID', `semanticZoom.${name} must be a finite number`)
  }
  return value
}

function validateLevelOverrides(levels: unknown): void {
  if (levels === undefined || levels === null) return
  if (!levels || typeof levels !== 'object' || Array.isArray(levels)) {
    throw new PoincareError('STYLE_INVALID', 'semanticZoom.levels must be an object')
  }
  for (const [key, val] of Object.entries(levels as Record<string, unknown>)) {
    if (!['peripheral', 'near', 'detailed', 'focus'].includes(key)) {
      throw new PoincareError('STYLE_INVALID', `semanticZoom.levels.${key} is not a valid level key`)
    }
    if (val === undefined || val === null) continue
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      throw new PoincareError('STYLE_INVALID', `semanticZoom.levels.${key} must be an object`)
    }
  }
}

export function validateSemanticZoomInput(input: SemanticZoomStyle | undefined, fallback = LIBRARY_DEFAULT_STYLE.semanticZoom): void {
  if (input === undefined || input === null) return
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new PoincareError('STYLE_INVALID', 'semanticZoom must be an object')
  }
  if (input.enabled !== undefined && typeof input.enabled !== 'boolean') {
    throw new PoincareError('STYLE_INVALID', 'semanticZoom.enabled must be boolean')
  }
  if (input.metric !== undefined && !METRICS.includes(input.metric)) {
    throw new PoincareError('STYLE_INVALID', `semanticZoom.metric must be one of: ${METRICS.join(', ')}`)
  }
  const metric = input.metric ?? fallback.metric ?? 'diskRadius'
  const detailed = input.detailedThreshold !== undefined ? assertFinite('detailedThreshold', input.detailedThreshold) : (fallback.detailedThreshold ?? 0.35)
  const near = input.nearThreshold !== undefined ? assertFinite('nearThreshold', input.nearThreshold) : (fallback.nearThreshold ?? 0.72)
  const hysteresis =
    input.hysteresis !== undefined ? assertFinite('hysteresis', input.hysteresis) : (fallback.hysteresis ?? 0.05)
  if (hysteresis < 0) throw new PoincareError('STYLE_INVALID', 'semanticZoom.hysteresis must be >= 0')
  if (metric === 'screenRadiusPx') {
    if (detailed <= near) {
      throw new PoincareError('STYLE_INVALID', 'semanticZoom: for screenRadiusPx, detailedThreshold must be > nearThreshold')
    }
  } else if (detailed >= near) {
    throw new PoincareError('STYLE_INVALID', 'semanticZoom: for distance metrics, detailedThreshold must be < nearThreshold')
  }
  validateLevelOverrides(input.levels)
}

export function validateSemanticZoomResolved(sz: SemanticZoomStyle): void {
  validateSemanticZoomInput(sz, LIBRARY_DEFAULT_STYLE.semanticZoom)
}