import type { EdgeStyleFn, NodeShape, NodeStyleFn, PoincareEdge, PoincareNode } from '@digitilius/poincare'
import { getSiteTheme } from '../scripts/theme-init'

type TeamPalette = { fill: string; stroke: string }

const LIVERY_DARK: Record<string, TeamPalette> = {
  ferrari: { fill: '#c40000', stroke: '#ffe8e8' },
  mercedes: { fill: '#00d2be', stroke: '#0a0f14' },
  'red-bull': { fill: '#1e41ff', stroke: '#f5c400' },
  mclaren: { fill: '#ff8000', stroke: '#1a2332' },
  'aston-martin': { fill: '#00594f', stroke: '#e8f5f0' },
  alpine: { fill: '#0090ff', stroke: '#ff87bc' },
  williams: { fill: '#005aff', stroke: '#e8f0ff' },
  haas: { fill: '#ffffff', stroke: '#1c1c1c' },
  'racing-bulls': { fill: '#6692ff', stroke: '#0f1729' },
  rb: { fill: '#6692ff', stroke: '#0f1729' },
  audi: { fill: '#ffffff', stroke: '#bb0a30' },
  cadillac: { fill: '#0a1628', stroke: '#c5a572' },
  tyrrell: { fill: '#003366', stroke: '#ffd700' },
  bar: { fill: '#ffffff', stroke: '#c8102e' },
  honda: { fill: '#e40521', stroke: '#f5f5f5' },
  brawn: { fill: '#7ed957', stroke: '#1a3d0a' },
  lotus: { fill: '#ffd700', stroke: '#004225' },
  'lotus-f1': { fill: '#ffd700', stroke: '#004225' },
  benetton: { fill: '#00cf00', stroke: '#003300' },
  jordan: { fill: '#ffd700', stroke: '#0a0a0a' },
  toleman: { fill: '#003087', stroke: '#f5f5f5' },
  minardi: { fill: '#ffffff', stroke: '#c8102e' },
  'toro-rosso': { fill: '#003189', stroke: '#c8102e' },
  alphatauri: { fill: '#2b4562', stroke: '#c0d4e8' },
  stewart: { fill: '#0033a0', stroke: '#ffffff' },
  jaguar: { fill: '#004225', stroke: '#c5b358' },
  renault: { fill: '#ffd700', stroke: '#0d0d0d' },
  'force-india': { fill: '#ff80c0', stroke: '#1a1028' },
  'racing-point': { fill: '#f596c4', stroke: '#0a2838' },
  sauber: { fill: '#52e252', stroke: '#0a1a0a' },
  'alfa-romeo': { fill: '#981e32', stroke: '#ffffff' },
  privateer: { fill: '#4a5568', stroke: '#e2e8f0' },
}

const LIVERY_LIGHT: Record<string, TeamPalette> = {
  ferrari: { fill: '#dc0000', stroke: '#4a0000' },
  mercedes: { fill: '#00a896', stroke: '#004d44' },
  'red-bull': { fill: '#1e41ff', stroke: '#0a1540' },
  mclaren: { fill: '#ff6b00', stroke: '#4a2400' },
  'aston-martin': { fill: '#00594f', stroke: '#003328' },
  alpine: { fill: '#0077d4', stroke: '#003a66' },
  williams: { fill: '#005aff', stroke: '#002a80' },
  haas: { fill: '#f0f0f0', stroke: '#333333' },
  'racing-bulls': { fill: '#4d73e6', stroke: '#1a2854' },
  rb: { fill: '#4d73e6', stroke: '#1a2854' },
  audi: { fill: '#e8e8e8', stroke: '#bb0a30' },
  cadillac: { fill: '#1a2744', stroke: '#8a7048' },
  tyrrell: { fill: '#004488', stroke: '#002244' },
  bar: { fill: '#f5f5f5', stroke: '#a00a20' },
  honda: { fill: '#e40521', stroke: '#6b020f' },
  brawn: { fill: '#5cb82e', stroke: '#2a5c14' },
  lotus: { fill: '#e6c200', stroke: '#4a5c00' },
  'lotus-f1': { fill: '#e6c200', stroke: '#4a5c00' },
  benetton: { fill: '#00b800', stroke: '#006400' },
  jordan: { fill: '#d4a800', stroke: '#5c4800' },
  toleman: { fill: '#003087', stroke: '#001844' },
  minardi: { fill: '#f8f8f8', stroke: '#a00a20' },
  'toro-rosso': { fill: '#003189', stroke: '#001a44' },
  alphatauri: { fill: '#2b4562', stroke: '#0f1a28' },
  stewart: { fill: '#0033a0', stroke: '#001a50' },
  jaguar: { fill: '#004225', stroke: '#002212' },
  renault: { fill: '#e6c200', stroke: '#5c4a00' },
  'force-india': { fill: '#e060a8', stroke: '#5c2040' },
  'racing-point': { fill: '#e080b0', stroke: '#5c3050' },
  sauber: { fill: '#40c040', stroke: '#1a501a' },
  'alfa-romeo': { fill: '#981e32', stroke: '#4a0f18' },
  privateer: { fill: '#94a3b8', stroke: '#334155' },
}

function palette(): Record<string, TeamPalette> {
  return getSiteTheme() === 'dark' ? LIVERY_DARK : LIVERY_LIGHT
}

function teamColors(liveryId: string): TeamPalette {
  const table = palette()
  return table[liveryId] ?? table.privateer
}

function metaType(node: PoincareNode): 'driver' | 'constructor' | undefined {
  return (node.metadata as { type?: string })?.type as 'driver' | 'constructor' | undefined
}

export const formula1NodeStyle: NodeStyleFn = (node) => {
  const type = metaType(node)
  const champs = Number((node.metadata as { championships?: number })?.championships ?? 0)
  if (type === 'driver') {
    return {
      shape: 'circle' as NodeShape,
      fill: '#6b7280',
      stroke: getSiteTheme() === 'dark' ? '#f3f4f6' : '#1f2937',
      strokeWidth: 0.002,
      haloWidth: champs > 0 ? 4 : 0,
      haloColor: champs > 0 ? 'rgba(255, 215, 0, 0.35)' : 'transparent',
    }
  }
  if (type === 'constructor') {
    const livery = String((node.metadata as { livery?: string })?.livery ?? 'privateer')
    const colors = teamColors(livery)
    return {
      shape: 'rounded-rect' as NodeShape,
      fill: colors.fill,
      stroke: colors.stroke,
      strokeWidth: 0.0025,
      haloWidth: champs > 0 ? 5 : 0,
      haloColor: champs > 0 ? 'rgba(255, 215, 0, 0.4)' : 'transparent',
    }
  }
  return {}
}

export const formula1EdgeStyle: EdgeStyleFn = (edge: PoincareEdge) => {
  if (edge.relation === 'became') {
    const gold = getSiteTheme() === 'dark' ? '#d4a017' : '#8a6a10'
    return {
      stroke: gold,
      width: 0.004,
      dashArray: '0.02 0.012',
      arrowEnd: true,
      opacity: 0.9,
    }
  }
  if (edge.relation === 'teammate') {
    const muted = getSiteTheme() === 'dark' ? '#9ca3af' : '#6b7280'
    return {
      stroke: muted,
      width: 0.003,
      dashArray: '0.008 0.01',
      opacity: 0.55,
    }
  }
  if (edge.relation === 'drove_for') {
    const targetLivery =
      edge.target.startsWith('constructor:')
        ? edge.target.slice('constructor:'.length)
        : edge.source.startsWith('constructor:')
          ? edge.source.slice('constructor:'.length)
          : 'privateer'
    const colors = teamColors(targetLivery)
    return {
      stroke: colors.fill,
      width: 0.005,
      opacity: 0.75,
    }
  }
  return {}
}