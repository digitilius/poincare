import type { EdgeRenderer, NodeRenderer } from '../style/types.js'

type AnyRenderer = NodeRenderer | EdgeRenderer

export class RendererHostManager<Ctx> {
  private readonly active = new Map<string, { name: string; host: SVGGElement; renderer: AnyRenderer }>()

  sync(
    key: string,
    rendererName: string,
    host: SVGGElement,
    renderer: AnyRenderer | null,
    ctx: Ctx,
    onError?: (error: Error) => void,
  ): void {
    if (!renderer) {
      this.release(key)
      return
    }
    const cur = this.active.get(key)
    if (cur && (cur.name !== rendererName || cur.host !== host)) {
      this.disposeEntry(cur, onError)
      this.active.delete(key)
    }
    const entry = this.active.get(key)
    if (!entry) {
      try {
        renderer.mount(host, ctx as never)
      } catch (e) {
        onError?.(e instanceof Error ? e : new Error(String(e)))
        return
      }
      this.active.set(key, { name: rendererName, host, renderer })
      return
    }
    try {
      renderer.update(host, ctx as never)
    } catch (e) {
      onError?.(e instanceof Error ? e : new Error(String(e)))
    }
  }

  release(key: string, onError?: (error: Error) => void): void {
    const cur = this.active.get(key)
    if (!cur) return
    this.disposeEntry(cur, onError)
    this.active.delete(key)
  }

  clear(onError?: (error: Error) => void): void {
    for (const [key] of this.active) this.release(key, onError)
  }

  disposeEntry(entry: { renderer: AnyRenderer; host: SVGGElement }, onError?: (error: Error) => void): void {
    if (!entry.renderer.dispose) return
    try {
      entry.renderer.dispose(entry.host)
    } catch (e) {
      onError?.(e instanceof Error ? e : new Error(String(e)))
    }
  }
}