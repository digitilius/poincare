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
import { assertThemeName, rejectUnsafeStyleInput, sanitizeResolvedStyle } from './sanitize.js'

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

  constructor(theme?: PoincareThemeName, initialStyle?: PoincareStyleInput, onApply?: () => void) {
    if (theme) assertThemeName(theme)
    this.themeName = theme ?? DEFAULT_THEME
    this.themeDefaults = themeStyle(this.themeName)
    this.userStyle = initialStyle ?? {}
    this.resolved = this.computeResolved()
    this.onApply = onApply
  }

  private computeResolved(): PoincareStyleConfig {
    const merged = applyUserStyle(this.themeDefaults, this.userStyle, this.themeDefaults)
    rejectUnsafeStyleInput(merged)
    return sanitizeResolvedStyle(merged)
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

  private recompute(): void {
    this.themeDefaults = themeStyle(this.themeName)
    this.resolved = this.computeResolved()
    this.styleEpoch += 1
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
    this.themeName = theme
    this.recompute()
    this.scheduleApply()
  }

  setStyle(style: PoincareStyleInput): void {
    this.userStyle = style
    this.recompute()
    this.scheduleApply()
  }

  updateStyle(partial: PoincareStyleInput): void {
    this.userStyle = mergeUserStylePatch(this.userStyle, partial, this.themeDefaults)
    this.recompute()
    this.scheduleApply()
  }

  resetStyle(): void {
    this.userStyle = {}
    this.nodeStyleFn = null
    this.edgeStyleFn = null
    this.labelFormatter = null
    this.recompute()
    this.scheduleApply()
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
    const parsed = JSON.parse(json) as { style?: PoincareStyleInput }
    const { theme, style } = parseImportStyle(json, this.themeName)
    this.themeName = theme
    this.themeDefaults = themeStyle(theme)
    this.userStyle = (parsed.style as PoincareStyleInput) ?? {}
    this.resolved = style
    this.styleEpoch += 1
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

  destroy(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf)
    this.raf = null
    this.onApply = undefined
  }
}