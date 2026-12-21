export type RendererErrorPhase = 'mount' | 'update' | 'dispose'

/** Dedupe renderer errors per style epoch so animation frames do not flood listeners. */
export class RendererErrorDeduper {
  private epoch = -1
  private readonly seen = new Set<string>()

  shouldEmit(epoch: number, rendererName: string, phase: RendererErrorPhase, elementId: string): boolean {
    if (epoch !== this.epoch) {
      this.epoch = epoch
      this.seen.clear()
    }
    const key = `${rendererName}\0${phase}\0${elementId}`
    if (this.seen.has(key)) return false
    this.seen.add(key)
    return true
  }

  reset(): void {
    this.epoch = -1
    this.seen.clear()
  }
}