import { LIBRARY_DEFAULT_STYLE } from './defaults.js'
import type { DeepPartial, PoincareStyleConfig, PoincareThemeName } from './types.js'
import { deepMergeStyle } from './merge.js'

function cloneBase(): PoincareStyleConfig {
  return structuredClone(LIBRARY_DEFAULT_STYLE)
}

const classicOverrides: DeepPartial<PoincareStyleConfig> = {
  disk: { background: '#ffffff', borderColor: '#d0d0d0' },
  nodes: {
    fill: '#9ecae1',
    stroke: '#3182bd',
    states: {
      default: {},
      focused: { stroke: '#08519c', haloColor: 'rgba(8,81,156,0.15)', haloWidth: 4 },
      selected: { stroke: '#e6550d', haloColor: 'rgba(230,85,13,0.2)', haloWidth: 5 },
      hovered: { stroke: '#6baed6' },
      focusRelated: {},
      peripheral: { opacity: 0.5 },
      disabled: { opacity: 0.25, visible: false },
    },
  },
  edges: {
    stroke: '#c8c8c8',
    incoming: { stroke: '#e76f51', width: 0.008 },
    outgoing: { stroke: '#2a9d8f', width: 0.008 },
    mutual: { stroke: '#7b68a6', width: 0.008 },
    tree: { stroke: '#aaaaaa', opacity: 0.4, width: 0.003 },
    states: {
      default: {},
      focused: { opacity: 0.9 },
      selected: { opacity: 1 },
      hovered: { opacity: 0.85 },
      focusRelated: { opacity: 0.75 },
      peripheral: { opacity: 0.3 },
      disabled: { visible: false },
    },
  },
  labels: { color: '#333333' },
}

const lightOverrides: DeepPartial<PoincareStyleConfig> = {
  disk: { background: '#fafafa', borderColor: '#e0e0e0' },
  nodes: {
    fill: '#74c0fc',
    stroke: '#339af0',
    states: {
      default: {},
      focused: { haloColor: 'rgba(51,154,240,0.18)', haloWidth: 4, stroke: '#1864ab' },
      selected: { haloColor: 'rgba(240,140,0,0.2)', haloWidth: 5, stroke: '#e67700' },
      hovered: {},
      focusRelated: {},
      peripheral: { opacity: 0.55 },
      disabled: { opacity: 0.25, visible: false },
    },
  },
  labels: { color: '#212529' },
  edges: { stroke: '#868e96' },
}

const darkOverrides: DeepPartial<PoincareStyleConfig> = {
  disk: { background: '#1a1b1e', borderColor: '#373a40' },
  nodes: {
    fill: '#4dabf7',
    stroke: '#74c0fc',
    states: {
      default: {},
      focused: { haloColor: 'rgba(116,192,252,0.25)', haloWidth: 5, stroke: '#a5d8ff' },
      selected: { haloColor: 'rgba(255,212,59,0.25)', haloWidth: 5, stroke: '#ffd43b' },
      hovered: {},
      focusRelated: {},
      peripheral: { opacity: 0.55 },
      disabled: { opacity: 0.25, visible: false },
    },
  },
  labels: {
    color: '#ced4da',
    states: {
      default: {},
      focused: { color: '#f8f9fa', background: '#1e2430', fontWeight: 600 },
      selected: { color: '#fff9db', background: '#2b3038', fontWeight: 600 },
      hovered: {},
      focusRelated: {},
      peripheral: { opacity: 0.75 },
      disabled: { visible: false },
    },
  },
  edges: {
    stroke: '#adb5bd',
    opacity: 0.72,
    incoming: { stroke: '#ff8787' },
    outgoing: { stroke: '#69db7c' },
    tree: { stroke: '#868e96', opacity: 0.55 },
  },
}

const minimalOverrides: DeepPartial<PoincareStyleConfig> = {
  disk: { background: '#ffffff', borderColor: '#eeeeee', borderWidth: 0.5 },
  nodes: {
    fill: '#ffffff',
    stroke: '#333333',
    strokeWidth: 0.0015,
    haloWidth: 0,
    states: {
      default: {},
      focused: { stroke: '#000000' },
      selected: { stroke: '#000000', haloColor: 'rgba(0,0,0,0.08)', haloWidth: 3 },
      hovered: {},
      focusRelated: {},
      peripheral: { opacity: 0.4 },
      disabled: { opacity: 0.2, visible: false },
    },
  },
  edges: {
    stroke: '#bbbbbb',
    width: 0.0025,
    opacity: 0.5,
    arrowSize: 6,
    incoming: { stroke: '#666666' },
    outgoing: { stroke: '#666666' },
  },
  labels: { fontFamily: 'ui-sans-serif, system-ui, sans-serif', color: '#111111', fontSize: 10 },
}

export function themeStyle(theme: PoincareThemeName): PoincareStyleConfig {
  const base = cloneBase()
  const map: Record<PoincareThemeName, DeepPartial<PoincareStyleConfig>> = {
    classic: classicOverrides,
    light: lightOverrides,
    dark: darkOverrides,
    minimal: minimalOverrides,
  }
  return deepMergeStyle(base, map[theme])
}

export const DEFAULT_THEME: PoincareThemeName = 'classic'