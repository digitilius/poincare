import type { PoincareNodeId } from './types.js'

export class FocusHistory {
  private back: PoincareNodeId[] = []
  private forward: PoincareNodeId[] = []
  private current: PoincareNodeId

  constructor(initial: PoincareNodeId) {
    this.current = initial
  }

  getCurrent(): PoincareNodeId {
    return this.current
  }

  canBack(): boolean {
    return this.back.length > 0
  }

  canForward(): boolean {
    return this.forward.length > 0
  }

  peekBackTarget(): PoincareNodeId | null {
    if (!this.back.length) return null
    return this.back[this.back.length - 1]!
  }

  peekForwardTarget(): PoincareNodeId | null {
    if (!this.forward.length) return null
    return this.forward[this.forward.length - 1]!
  }

  push(next: PoincareNodeId): void {
    if (next === this.current) return
    this.back.push(this.current)
    this.forward = []
    this.current = next
  }

  backStep(): PoincareNodeId | null {
    if (!this.back.length) return null
    this.forward.push(this.current)
    this.current = this.back.pop()!
    return this.current
  }

  forwardStep(): PoincareNodeId | null {
    if (!this.forward.length) return null
    this.back.push(this.current)
    this.current = this.forward.pop()!
    return this.current
  }

  snapshot(): { back: PoincareNodeId[]; forward: PoincareNodeId[]; current: PoincareNodeId } {
    return { back: [...this.back], forward: [...this.forward], current: this.current }
  }
}