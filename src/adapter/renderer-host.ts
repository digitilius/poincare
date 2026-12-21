import type { EdgeRenderer, NodeRenderer } from '../style/types.js'
import type { RendererErrorPhase } from '../style/renderer-errors.js'

type AnyRenderer = NodeRenderer | EdgeRenderer

export type RendererErrorHandler = (
  phase: RendererErrorPhase,
  error: Error,
  info: { rendererName: string; elementId: string },
) => void

export class RendererHostManager<Ctx> {
  private readonly active = new Map<string, { name: string; host: SVGGElement; renderer: AnyRenderer }>()

  sync(
    key: string,
    rendererName: string,
    host: SVGGElement,
    renderer: AnyRenderer | null,
    ctx: Ctx,
    onError?: RendererErrorHandler,
  ): void {
    if (!renderer) {
      this.release(key, onError)
      return
    }
    const cur = this.active.get(key)
    if (cur && (cur.name !== rendererName || cur.host !== host || cur.renderer !== renderer)) {
      this.disposeEntry(cur, onError)
      host.replaceChildren()
      this.active.delete(key)
    }
    const entry = this.active.get(key)
    if (!entry) {
      try {
        renderer.mount(host, ctx as never)
      } catch (e) {
        onError?.('mount', e instanceof Error ? e : new Error(String(e)), { rendererName, elementId: key })
        return
      }
      this.active.set(key, { name: rendererName, host, renderer })
      return
    }
    try {
      renderer.update(host, ctx as never)
    } catch (e) {
      onError?.('update', e instanceof Error ? e : new Error(String(e)), { rendererName, elementId: key })
    }
  }

  release(key: string, onError?: RendererErrorHandler): void {
    const cur = this.active.get(key)
    if (!cur) return
    this.disposeEntry(cur, onError, key)
    hostCleanup(cur.host)
    this.active.delete(key)
  }

  releaseByRendererName(rendererName: string, onError?: RendererErrorHandler): void {
    for (const [key, entry] of this.active) {
      if (entry.name !== rendererName) continue
      this.disposeEntry(entry, onError, key)
      hostCleanup(entry.host)
      this.active.delete(key)
    }
  }

  clear(onError?: RendererErrorHandler): void {
    for (const [key] of this.active) this.release(key, onError)
  }

  disposeEntry(
    entry: { name: string; renderer: AnyRenderer; host: SVGGElement },
    onError?: RendererErrorHandler,
    elementId?: string,
  ): void {
    if (!entry.renderer.dispose) return
    try {
      entry.renderer.dispose(entry.host)
    } catch (e) {
      onError?.('dispose', e instanceof Error ? e : new Error(String(e)), {
        rendererName: entry.name,
        elementId: elementId ?? '',
      })
    }
  }
}

function hostCleanup(host: SVGGElement): void {
  host.replaceChildren()
}