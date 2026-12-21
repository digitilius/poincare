import type { PoincareStyleInput, PoincareThemeName } from './types.js'
import type {
  EdgeStyleFn,
  LabelFormatter,
  NodeStyleFn,
  PoincareStyleConfig,
} from './types.js'
import { applyUserStyle, mergeUserStylePatch } from './merge.js'
import { exportStyleJson, parseImportStyle } from './import-export.js'
import { DEFAULT_THEME, themeStyle } from './themes.js'
import { RendererRegistry } from './renderer-registry.js'
import { validateSemanticZoomResolved } from './semantic-zoom-validate.js'
import { assertThemeName, rejectUnsafeStyleInput, sanitizeResolvedStyle } from './sanitize.js'
import type { EdgeRenderer, NodeRenderer } from './types.js'

export class StyleManager {
  private themeName: PoincareThemeName
  private themeDefaults: PoincareStyleConfig
  private userStyle: PoincareStyleInput = {}
  private resolved: PoincareStyleConfig
  private nodeStyleFn: NodeStyleFn | null = null
  private edgeStyleFn: EdgeStyleFn | null = null
  private labelFormatter: LabelFormatter | null = null
  private styleEpoch = 0
  private raf: number | null = null
  private pending = false
  private onApply?: () => void
  private onRendererRegistryChange?: (kind: 'node' | 'edge', name: string) => void
  readonly renderers = new RendererRegistry()

  constructor(theme?: PoincareThemeName, initialStyle?: PoincareStyleInput, onApply?: () => void) {
    if (theme) assertThemeName(theme)
    this.themeName = theme ?? DEFAULT_THEME
    this.themeDefaults = themeStyle(this.themeName)
    this.userStyle = initialStyle ?? {}
    const { themeDefaults, resolved } = this.resolveCandidate(this.themeName, this.userStyle)
    this.themeDefaults = themeDefaults
    this.resolved = resolved
    this.onApply = onApply
  }

  private resolveCandidate(
    themeName: PoincareThemeName,
    userStyle: PoincareStyleInput,
  ): { themeDefaults: PoincareStyleConfig; resolved: PoincareStyleConfig } {
    const themeDefaults = themeStyle(themeName)
    const merged = applyUserStyle(themeDefaults, userStyle, themeDefaults)
    rejectUnsafeStyleInput(merged)
    validateSemanticZoomResolved(merged.semanticZoom)
    const resolved = sanitizeResolvedStyle(merged)
    return { themeDefaults, resolved }
  }

  private commitState(
    themeName: PoincareThemeName,
    userStyle: PoincareStyleInput,
    themeDefaults: PoincareStyleConfig,
    resolved: PoincareStyleConfig,
  ): void {
    this.themeName = themeName
    this.themeDefaults = themeDefaults
    this.userStyle = userStyle
    this.resolved = resolved
    this.styleEpoch += 1
  }

  getEpoch(): number {
    return this.styleEpoch
  }

  getTheme(): PoincareThemeName {
    return this.themeName
  }

  getResolved(): PoincareStyleConfig {
    return structuredClone(this.resolved)
  }

  hasFunctions(): boolean {
    return !!(this.nodeStyleFn || this.edgeStyleFn || this.labelFormatter)
  }

  getNodeStyleFn(): NodeStyleFn | null {
    return this.nodeStyleFn
  }

  getEdgeStyleFn(): EdgeStyleFn | null {
    return this.edgeStyleFn
  }

  getLabelFormatter(): LabelFormatter | null {
    return this.labelFormatter
  }

  private scheduleApply(): void {
    if (!this.onApply) return
    this.pending = true
    if (this.raf !== null) return
    this.raf = requestAnimationFrame(() => {
      this.raf = null
      this.flushApplySync()
    })
  }

  private flushApplySync(): void {
    if (this.raf !== null) {
      cancelAnimationFrame(this.raf)
      this.raf = null
    }
    if (!this.pending) return
    this.pending = false
    this.onApply?.()
  }

  invalidate(apply = true): void {
    this.styleEpoch += 1
    if (apply) this.scheduleApply()
  }

  setTheme(theme: PoincareThemeName): void {
    assertThemeName(theme)
    const { themeDefaults, resolved } = this.resolveCandidate(theme, this.userStyle)
    this.commitState(theme, this.userStyle, themeDefaults, resolved)
    this.scheduleApply()
  }

  setStyle(style: PoincareStyleInput): void {
    const { themeDefaults, resolved } = this.resolveCandidate(this.themeName, style)
    this.commitState(this.themeName, style, themeDefaults, resolved)
    this.scheduleApply()
  }

  updateStyle(partial: PoincareStyleInput): void {
    const nextUser = mergeUserStylePatch(this.userStyle, partial, this.themeDefaults)
    const { themeDefaults, resolved } = this.resolveCandidate(this.themeName, nextUser)
    this.commitState(this.themeName, nextUser, themeDefaults, resolved)
    this.scheduleApply()
  }

  resetStyle(): void {
    this.nodeStyleFn = null
    this.edgeStyleFn = null
    this.labelFormatter = null
    const { themeDefaults, resolved } = this.resolveCandidate(this.themeName, {})
    this.commitState(this.themeName, {}, themeDefaults, resolved)
    this.scheduleApply()
  }

  registerNodeRenderer(name: string, renderer: NodeRenderer): void {
    const prev = this.renderers.peekNodeRenderer(name)
    this.renderers.registerNodeRenderer(name, renderer)
    if (prev && prev !== renderer) this.onRendererRegistryChange?.('node', name)
    this.invalidate()
  }

  unregisterNodeRenderer(name: string): void {
    this.renderers.unregisterNodeRenderer(name)
    this.invalidate()
  }

  registerEdgeRenderer(name: string, renderer: EdgeRenderer): void {
    const prev = this.renderers.peekEdgeRenderer(name)
    this.renderers.registerEdgeRenderer(name, renderer)
    if (prev && prev !== renderer) this.onRendererRegistryChange?.('edge', name)
    this.invalidate()
  }

  unregisterEdgeRenderer(name: string): void {
    this.renderers.unregisterEdgeRenderer(name)
    this.invalidate()
  }

  setNodeStyle(fn: NodeStyleFn | null): void {
    this.nodeStyleFn = fn
    this.invalidate()
  }

  setEdgeStyle(fn: EdgeStyleFn | null): void {
    this.edgeStyleFn = fn
    this.invalidate()
  }

  setLabelFormatter(fn: LabelFormatter | null): void {
    this.labelFormatter = fn
    this.invalidate()
    this.flushApplySync()
  }

  exportStyle(): string {
    return exportStyleJson(this.themeName, this.resolved, this.hasFunctions())
  }

  importStyle(json: string): void {
    const { theme, style } = parseImportStyle(json, this.themeName)
    const parsed = JSON.parse(json) as { style?: PoincareStyleInput }
    const userStyle = parsed.style ?? {}
    this.commitState(theme, userStyle, themeStyle(theme), style)
    this.scheduleApply()
  }

  refreshStyles(): void {
    this.styleEpoch += 1
    this.pending = true
    this.flushApplySync()
  }

  setOnApply(fn: () => void): void {
    this.onApply = fn
  }

  setOnRendererRegistryChange(fn: (kind: 'node' | 'edge', name: string) => void): void {
    this.onRendererRegistryChange = fn
  }

  destroy(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf)
    this.raf = null
    this.onApply = undefined
  }
}