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
  openai: { fill: '#10a37f', stroke: '#e8fff8', halo: 'rgba(16, 163, 127, 0.28)' },
  anthropic: { fill: '#d4a574', stroke: '#2a1f14', halo: 'rgba(212, 165, 116, 0.35)' },
  google: { fill: '#4285f4', stroke: '#e8f0fe', halo: 'rgba(66, 133, 244, 0.3)' },
  meta: { fill: '#0668e1', stroke: '#e8f2ff', halo: 'rgba(6, 104, 225, 0.28)' },
  mistral: { fill: '#f97316', stroke: '#1a1208', halo: 'rgba(249, 115, 22, 0.3)' },
  xai: { fill: '#f5f5f5', stroke: '#0a0a0a', halo: 'rgba(245, 245, 245, 0.22)' },
  deepseek: { fill: '#6366f1', stroke: '#e0e7ff', halo: 'rgba(99, 102, 241, 0.28)' },
  qwen: { fill: '#a855f7', stroke: '#f3e8ff', halo: 'rgba(168, 85, 247, 0.28)' },
  cohere: { fill: '#22c55e', stroke: '#052e14', halo: 'rgba(34, 197, 94, 0.25)' },
}

const MAJOR_LIGHT: Record<string, Accent> = {
  openai: { fill: '#0d8c6d', stroke: '#064a3a', halo: 'rgba(13, 140, 109, 0.22)' },
  anthropic: { fill: '#c4956a', stroke: '#4a3628', halo: 'rgba(196, 149, 106, 0.25)' },
  google: { fill: '#3367d6', stroke: '#1a3d80', halo: 'rgba(51, 103, 214, 0.22)' },
  meta: { fill: '#0554c7', stroke: '#032a64', halo: 'rgba(5, 84, 199, 0.22)' },
  mistral: { fill: '#ea580c', stroke: '#5c2806', halo: 'rgba(234, 88, 12, 0.22)' },
  xai: { fill: '#374151', stroke: '#111827', halo: 'rgba(55, 65, 81, 0.18)' },
  deepseek: { fill: '#4f46e5', stroke: '#1e1b4b', halo: 'rgba(79, 70, 229, 0.22)' },
  qwen: { fill: '#9333ea', stroke: '#3b0764', halo: 'rgba(147, 51, 234, 0.22)' },
  cohere: { fill: '#16a34a', stroke: '#14532d', halo: 'rgba(22, 163, 74, 0.2)' },
}

const CYCLE_DARK = [
  { fill: '#64748b', stroke: '#e2e8f0', halo: 'rgba(100, 116, 139, 0.22)' },
  { fill: '#0ea5e9', stroke: '#e0f2fe', halo: 'rgba(14, 165, 233, 0.22)' },
  { fill: '#ec4899', stroke: '#fce7f3', halo: 'rgba(236, 72, 153, 0.22)' },
  { fill: '#84cc16', stroke: '#1a2e05', halo: 'rgba(132, 204, 22, 0.22)' },
  { fill: '#eab308', stroke: '#422006', halo: 'rgba(234, 179, 8, 0.22)' },
  { fill: '#14b8a6', stroke: '#042f2e', halo: 'rgba(20, 184, 166, 0.22)' },
]

const CYCLE_LIGHT = CYCLE_DARK.map((c) => ({
  ...c,
  halo: c.halo.replace('0.22', '0.18'),
}))

const CAPABILITY_DARK: Record<string, Accent> = {
  reasoning: { fill: '#475569', stroke: '#cbd5e1', halo: 'rgba(71, 85, 105, 0.2)' },
  vision: { fill: '#7c3aed', stroke: '#ede9fe', halo: 'rgba(124, 58, 237, 0.25)' },
  audio: { fill: '#0891b2', stroke: '#cffafe', halo: 'rgba(8, 145, 178, 0.22)' },
  video: { fill: '#db2777', stroke: '#fce7f3', halo: 'rgba(219, 39, 119, 0.22)' },
  'context-1m': { fill: '#ca8a04', stroke: '#fef9c3', halo: 'rgba(202, 138, 4, 0.22)' },
}

const CAPABILITY_LIGHT: Record<string, Accent> = {
  reasoning: { fill: '#64748b', stroke: '#334155', halo: 'rgba(100, 116, 139, 0.18)' },
  vision: { fill: '#6d28d9', stroke: '#3b0764', halo: 'rgba(109, 40, 217, 0.2)' },
  audio: { fill: '#0e7490', stroke: '#164e63', halo: 'rgba(14, 116, 144, 0.18)' },
  video: { fill: '#be185d', stroke: '#500724', halo: 'rgba(190, 24, 93, 0.18)' },
  'context-1m': { fill: '#a16207', stroke: '#422006', halo: 'rgba(161, 98, 7, 0.18)' },
}

function majorTable(): Record<string, Accent> {
  return getSiteTheme() === 'dark' ? MAJOR_DARK : MAJOR_LIGHT
}

function cycleTable(): Accent[] {
  return getSiteTheme() === 'dark' ? CYCLE_DARK : CYCLE_LIGHT
}

function capabilityTable(): Record<string, Accent> {
  return getSiteTheme() === 'dark' ? CAPABILITY_DARK : CAPABILITY_LIGHT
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

export const aiModelsBaseStyle: PoincareStyleInput = {
  semanticZoom: {
    enabled: true,
    metric: 'diskRadius',
    detailedThreshold: 0.3,
    nearThreshold: 0.65,
    hysteresis: 0.04,
    levels: {
      peripheral: {
        labels: { visible: false, maxChars: 8 },
        nodes: { imageVisible: false, radius: 0.01 },
      },
      near: {
        labels: { visible: true, maxChars: 14 },
        nodes: { imageVisible: false, radius: 0.014 },
      },
      detailed: {
        labels: { visible: true, maxChars: 28 },
        nodes: { imageVisible: false, radius: 0.018 },
      },
    },
  },
}

export const aiModelsLabelFormatter: LabelFormatter = (node, ctx) => {
  const type = metaType(node)
  if (type === 'model' && ctx.lod === 'peripheral') return ''
  if (type === 'model') {
    const label = node.label ?? ''
    return label.length > 28 ? `${label.slice(0, 26)}…` : label
  }
  return node.label ?? ''
}

export const aiModelsNodeStyle: NodeStyleFn = (node, ctx) => {
  const type = metaType(node)
  if (type === 'provider') {
    const slug = String((node.metadata as { providerSlug?: string })?.providerSlug ?? 'unknown')
    const accent = providerAccent(slug)
    return {
      shape: 'circle' as NodeShape,
      fill: accent.fill,
      stroke: accent.stroke,
      strokeWidth: 0.0025,
      radius: ctx.lod === 'peripheral' ? 0.032 : 0.038,
      haloWidth: 6,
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
      strokeWidth: 0.002,
      haloWidth: 4,
      haloColor: accent.halo,
    }
  }
  if (type === 'model') {
    const slug = String((node.metadata as { providerSlug?: string })?.providerSlug ?? 'unknown')
    const accent = providerAccent(slug)
    const open = Boolean((node.metadata as { isOpenWeight?: boolean })?.isOpenWeight)
  const dark = getSiteTheme() === 'dark'
    return {
      shape: 'circle' as NodeShape,
      fill: accent.fill,
      fillOpacity: open ? 0.45 : 0.28,
      stroke: accent.stroke,
      strokeWidth: open ? 0.0022 : 0.0015,
      radius: ctx.lod === 'peripheral' ? 0.008 : ctx.lod === 'near' ? 0.01 : 0.012,
      haloWidth: ctx.isFocused || ctx.isFocusRelated ? 3 : 0,
      haloColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    }
  }
  return {}
}

export const aiModelsEdgeStyle: EdgeStyleFn = (edge: PoincareEdge) => {
  const baseOpacity = 0.2
  if (edge.relation === 'has_capability') {
    return {
      stroke: getSiteTheme() === 'dark' ? '#94a3b8' : '#64748b',
      width: 0.0025,
      opacity: baseOpacity * 0.65,
      dashArray: '0.012 0.014',
    }
  }
  if (edge.relation === 'offered_by') {
    return {
      stroke: getSiteTheme() === 'dark' ? '#9ca3af' : '#94a3b8',
      width: 0.0028,
      opacity: baseOpacity,
    }
  }
  return { opacity: 0.15 }
}