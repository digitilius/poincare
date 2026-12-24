import type {
  EdgeStyleFn,
  LabelFormatter,
  NodeShape,
  NodeStyleFn,
  PoincareEdge,
  PoincareNode,
  PoincareStyleInput,
} from '@digitilius/poincare'
import { getSiteTheme } from '../scripts/theme-init'

type Accent = { fill: string; stroke: string; halo: string }

const MAJOR_DARK: Record<string, Accent> = {
  openai: { fill: '#10a37f', stroke: '#ecfdf5', halo: 'rgba(16, 163, 127, 0.52)' },
  anthropic: { fill: '#d4a574', stroke: '#fff7ed', halo: 'rgba(212, 165, 116, 0.5)' },
  google: { fill: '#5b9aff', stroke: '#eff6ff', halo: 'rgba(91, 154, 255, 0.48)' },
  meta: { fill: '#3d8bfd', stroke: '#eff6ff', halo: 'rgba(61, 139, 253, 0.48)' },
  mistral: { fill: '#fb923c', stroke: '#fff7ed', halo: 'rgba(251, 146, 60, 0.45)' },
  xai: { fill: '#e5e7eb', stroke: '#f9fafb', halo: 'rgba(229, 231, 235, 0.38)' },
  deepseek: { fill: '#818cf8', stroke: '#eef2ff', halo: 'rgba(129, 140, 248, 0.48)' },
  qwen: { fill: '#c084fc', stroke: '#faf5ff', halo: 'rgba(192, 132, 252, 0.45)' },
  cohere: { fill: '#4ade80', stroke: '#ecfdf5', halo: 'rgba(74, 222, 128, 0.42)' },
}

const MAJOR_LIGHT: Record<string, Accent> = {
  openai: { fill: '#0d8c6d', stroke: '#064a3a', halo: 'rgba(13, 140, 109, 0.28)' },
  anthropic: { fill: '#c4956a', stroke: '#4a3628', halo: 'rgba(196, 149, 106, 0.32)' },
  google: { fill: '#3367d6', stroke: '#1a3d80', halo: 'rgba(51, 103, 214, 0.26)' },
  meta: { fill: '#0554c7', stroke: '#032a64', halo: 'rgba(5, 84, 199, 0.26)' },
  mistral: { fill: '#ea580c', stroke: '#5c2806', halo: 'rgba(234, 88, 12, 0.26)' },
  xai: { fill: '#374151', stroke: '#111827', halo: 'rgba(55, 65, 81, 0.22)' },
  deepseek: { fill: '#4f46e5', stroke: '#1e1b4b', halo: 'rgba(79, 70, 229, 0.26)' },
  qwen: { fill: '#9333ea', stroke: '#3b0764', halo: 'rgba(147, 51, 234, 0.26)' },
  cohere: { fill: '#16a34a', stroke: '#14532d', halo: 'rgba(22, 163, 74, 0.24)' },
}

const CYCLE_DARK = [
  { fill: '#94a3b8', stroke: '#f1f5f9', halo: 'rgba(148, 163, 184, 0.42)' },
  { fill: '#38bdf8', stroke: '#f0f9ff', halo: 'rgba(56, 189, 248, 0.4)' },
  { fill: '#f472b6', stroke: '#fdf2f8', halo: 'rgba(244, 114, 182, 0.4)' },
  { fill: '#a3e635', stroke: '#f7fee7', halo: 'rgba(163, 230, 53, 0.38)' },
  { fill: '#facc15', stroke: '#fefce8', halo: 'rgba(250, 204, 21, 0.38)' },
  { fill: '#2dd4bf', stroke: '#f0fdfa', halo: 'rgba(45, 212, 191, 0.38)' },
]

const CYCLE_LIGHT = [
  { fill: '#64748b', stroke: '#334155', halo: 'rgba(100, 116, 139, 0.22)' },
  { fill: '#0ea5e9', stroke: '#0c4a6e', halo: 'rgba(14, 165, 233, 0.22)' },
  { fill: '#ec4899', stroke: '#831843', halo: 'rgba(236, 72, 153, 0.22)' },
  { fill: '#84cc16', stroke: '#365314', halo: 'rgba(132, 204, 22, 0.22)' },
  { fill: '#eab308', stroke: '#713f12', halo: 'rgba(234, 179, 8, 0.22)' },
  { fill: '#14b8a6', stroke: '#134e4a', halo: 'rgba(20, 184, 166, 0.22)' },
]

const CAPABILITY_DARK: Record<string, Accent> = {
  reasoning: { fill: '#64748b', stroke: '#e2e8f0', halo: 'rgba(100, 116, 139, 0.4)' },
  vision: { fill: '#a78bfa', stroke: '#f5f3ff', halo: 'rgba(167, 139, 250, 0.45)' },
  audio: { fill: '#22d3ee', stroke: '#ecfeff', halo: 'rgba(34, 211, 238, 0.4)' },
  video: { fill: '#f472b6', stroke: '#fdf2f8', halo: 'rgba(244, 114, 182, 0.4)' },
  'context-1m': { fill: '#fbbf24', stroke: '#fffbeb', halo: 'rgba(251, 191, 36, 0.4)' },
}

const CAPABILITY_LIGHT: Record<string, Accent> = {
  reasoning: { fill: '#64748b', stroke: '#334155', halo: 'rgba(100, 116, 139, 0.2)' },
  vision: { fill: '#6d28d9', stroke: '#3b0764', halo: 'rgba(109, 40, 217, 0.22)' },
  audio: { fill: '#0e7490', stroke: '#164e63', halo: 'rgba(14, 116, 144, 0.2)' },
  video: { fill: '#be185d', stroke: '#500724', halo: 'rgba(190, 24, 93, 0.2)' },
  'context-1m': { fill: '#a16207', stroke: '#422006', halo: 'rgba(161, 98, 7, 0.2)' },
}

function isDark(): boolean {
  return getSiteTheme() === 'dark'
}

function majorTable(): Record<string, Accent> {
  return isDark() ? MAJOR_DARK : MAJOR_LIGHT
}

function cycleTable(): Accent[] {
  return isDark() ? CYCLE_DARK : CYCLE_LIGHT
}

function capabilityTable(): Record<string, Accent> {
  return isDark() ? CAPABILITY_DARK : CAPABILITY_LIGHT
}

function hashSlug(slug: string): number {
  let h = 0
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function providerMonogram(slug: string): string {
  const parts = slug.split(/[-_]+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0].slice(0, 1) + parts[1].slice(0, 1)).toUpperCase()
  }
  return slug.slice(0, 2).toUpperCase()
}

function providerAccent(slug: string): Accent {
  const major = majorTable()
  if (major[slug]) return major[slug]
  return cycleTable()[hashSlug(slug) % cycleTable().length]!
}

function metaType(node: PoincareNode): string | undefined {
  return (node.metadata as { type?: string })?.type
}

function truncateLabel(label: string, max: number): string {
  if (label.length <= max) return label
  return `${label.slice(0, Math.max(1, max - 1))}…`
}

/** Install AI Models viewer style + paint hooks (initial mount and graph remount). */
export function bindAiModelsViewerStyles(
  v: {
    updateStyle: (s: PoincareStyleInput) => void
    setNodeStyle: (fn: NodeStyleFn) => void
    setEdgeStyle: (fn: EdgeStyleFn) => void
    setLabelFormatter: (fn: LabelFormatter) => void
  },
): void {
  v.updateStyle(aiModelsViewerStyle())
  v.setNodeStyle(aiModelsNodeStyle)
  v.setEdgeStyle(aiModelsEdgeStyle)
  v.setLabelFormatter(aiModelsLabelFormatter)
}

/** Re-paint theme-aware hooks without re-merging semantic zoom (preserves label LOD across site theme toggles). */
export function refreshAiModelsViewerTheme(
  v: {
    setNodeStyle: (fn: NodeStyleFn) => void
    setEdgeStyle: (fn: EdgeStyleFn) => void
    setLabelFormatter: (fn: LabelFormatter) => void
  },
): void {
  v.setNodeStyle(aiModelsNodeStyle)
  v.setEdgeStyle(aiModelsEdgeStyle)
  v.setLabelFormatter(aiModelsLabelFormatter)
}

/** Theme-aware viewer style (disk + semantic zoom). Call on mount and site-theme changes. */
export function aiModelsViewerStyle(): PoincareStyleInput {
  const dark = isDark()
  return {
    disk: {
      borderVisible: true,
      borderWidth: dark ? 1.25 : 1,
      borderColor: dark ? 'rgba(203, 213, 225, 0.45)' : 'rgba(148, 163, 184, 0.4)',
      padding: 0.04,
    },
    labels: {
      maxVisible: null,
    },
    semanticZoom: {
      enabled: true,
      metric: 'diskRadius',
      detailedThreshold: 0.2,
      nearThreshold: 0.42,
      hysteresis: 0.05,
      levels: {
        peripheral: {
          labels: { visible: true, maxChars: 14 },
          nodes: { imageVisible: false, radius: 0.006 },
        },
        near: {
          labels: { visible: true, maxChars: 20 },
          nodes: { imageVisible: false, radius: 0.009 },
        },
        detailed: {
          labels: { visible: true, maxChars: 24 },
          nodes: { imageVisible: false, radius: 0.011 },
        },
      },
    },
  }
}

export const aiModelsLabelFormatter: LabelFormatter = (node, ctx, defaultLabel) => {
  const type = metaType(node)
  const label = (node.label ?? defaultLabel ?? '').trim()

  if (type === 'provider') {
    return truncateLabel(label, 22)
  }
  if (type === 'capability') {
    return truncateLabel(label, 16)
  }
  if (type === 'model') {
    if (ctx.isFocused) {
      return truncateLabel(label, 32)
    }
    if (ctx.lod === 'peripheral') return ''
    if (ctx.isFocusRelated) {
      return truncateLabel(label, ctx.lod === 'near' ? 18 : 22)
    }
    // Near/detailed ring captions selected by the viewer label quota (same set as on first paint).
    return truncateLabel(label, 14)
  }
  return label
}

export const aiModelsNodeStyle: NodeStyleFn = (node, ctx) => {
  const type = metaType(node)
  const dark = isDark()

  if (type === 'provider') {
    const slug = String((node.metadata as { providerSlug?: string })?.providerSlug ?? 'unknown')
    const accent = providerAccent(slug)
    const baseRadius = ctx.lod === 'peripheral' ? 0.044 : 0.052
    return {
      shape: 'circle' as NodeShape,
      fill: accent.fill,
      stroke: accent.stroke,
      strokeWidth: dark ? 0.0032 : 0.0028,
      radius: baseRadius,
      haloWidth: dark ? 10 : 8,
      haloColor: accent.halo,
      icon: providerMonogram(slug),
    }
  }
  if (type === 'capability') {
    const cap = String((node.metadata as { capability?: string })?.capability ?? 'reasoning')
    const accent = capabilityTable()[cap] ?? capabilityTable().reasoning
    return {
      shape: 'diamond' as NodeShape,
      fill: accent.fill,
      stroke: accent.stroke,
      strokeWidth: dark ? 0.0028 : 0.0022,
      radius: ctx.lod === 'peripheral' ? 0.028 : 0.034,
      haloWidth: dark ? 7 : 5,
      haloColor: accent.halo,
    }
  }
  if (type === 'model') {
    const slug = String((node.metadata as { providerSlug?: string })?.providerSlug ?? 'unknown')
    const accent = providerAccent(slug)
    const open = Boolean((node.metadata as { isOpenWeight?: boolean })?.isOpenWeight)
    return {
      shape: 'circle' as NodeShape,
      fill: accent.fill,
      fillOpacity: dark ? (open ? 0.62 : 0.42) : open ? 0.5 : 0.32,
      stroke: accent.stroke,
      strokeWidth: dark ? (open ? 0.0024 : 0.0018) : open ? 0.0022 : 0.0015,
      radius: ctx.lod === 'peripheral' ? 0.007 : ctx.lod === 'near' ? 0.0085 : 0.01,
      haloWidth: ctx.isFocused || ctx.isFocusRelated ? (dark ? 4 : 3) : 0,
      haloColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.1)',
    }
  }
  return {}
}

export const aiModelsEdgeStyle: EdgeStyleFn = (edge: PoincareEdge, ctx) => {
  const dark = isDark()
  const baseOpacity = (dark ? 0.34 : 0.22) * (ctx?.isFocusRelated ? 1.25 : 1)
  const strokeCapability = dark ? '#cbd5e1' : '#64748b'
  const strokeOffered = dark ? '#e2e8f0' : '#94a3b8'

  if (edge.relation === 'has_capability') {
    return {
      stroke: strokeCapability,
      width: dark ? 0.003 : 0.0025,
      opacity: baseOpacity * 0.75,
      dashArray: '0.01 0.012',
    }
  }
  if (edge.relation === 'offered_by') {
    return {
      stroke: strokeOffered,
      width: dark ? 0.0032 : 0.0028,
      opacity: baseOpacity,
    }
  }
  return { opacity: dark ? 0.28 : 0.18 }
}