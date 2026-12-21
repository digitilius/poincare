import type { NodeStyleContext, SemanticZoomLevel, SemanticZoomStyle } from './types.js'

export type SemanticZoomMetric = NonNullable<SemanticZoomStyle['metric']>

export function metricValue(ctx: NodeStyleContext, metric: SemanticZoomMetric): number {
  switch (metric) {
    case 'hyperbolicDistance':
      return ctx.hyperbolicDistance
    case 'screenRadiusPx':
      return ctx.screenRadiusPx
    case 'graphDistance':
      return Number.isFinite(ctx.graphDistance) ? ctx.graphDistance : Infinity
    case 'diskRadius':
    default:
      return ctx.diskRadius
  }
}

function isScreenMetric(metric: SemanticZoomMetric): boolean {
  return metric === 'screenRadiusPx'
}

function classifyDistanceLike(value: number, detailed: number, near: number, h: number, prev: SemanticZoomLevel): SemanticZoomLevel {
  if (prev === 'detailed') {
    if (value < detailed + h) return 'detailed'
    if (value < near + h) return 'near'
    return 'peripheral'
  }
  if (prev === 'near') {
    if (value < detailed) return 'detailed'
    if (value < near + h) return 'near'
    return 'peripheral'
  }
  if (value < detailed) return 'detailed'
  if (value < near) return 'near'
  return 'peripheral'
}

function classifyScreenRadiusPx(value: number, detailed: number, near: number, h: number, prev: SemanticZoomLevel): SemanticZoomLevel {
  if (prev === 'detailed') {
    if (value >= detailed - h) return 'detailed'
    if (value >= near - h) return 'near'
    return 'peripheral'
  }
  if (prev === 'near') {
    if (value >= detailed) return 'detailed'
    if (value >= near - h) return 'near'
    return 'peripheral'
  }
  if (value >= detailed) return 'detailed'
  if (value >= near) return 'near'
  return 'peripheral'
}

/** Per-viewer LOD state with hysteresis (shared map must not cross instances). */
export class SemanticZoomLodState {
  private readonly lodByNode = new Map<string, SemanticZoomLevel>()

  reset(): void {
    this.lodByNode.clear()
  }

  clearNode(id: string): void {
    this.lodByNode.delete(id)
  }

  classify(id: string, config: SemanticZoomStyle, ctx: NodeStyleContext): SemanticZoomLevel {
    if (!config.enabled) return 'detailed'
    const metric = config.metric ?? 'diskRadius'
    const value = metricValue(ctx, metric)
    const detailed = config.detailedThreshold ?? 0.35
    const near = config.nearThreshold ?? 0.72
    const h = Math.max(0, config.hysteresis ?? 0.05)
    const prev = this.lodByNode.get(id) ?? 'peripheral'

    const next = isScreenMetric(metric)
      ? classifyScreenRadiusPx(value, detailed, near, h, prev)
      : classifyDistanceLike(value, detailed, near, h, prev)

    this.lodByNode.set(id, next)
    return next
  }
}