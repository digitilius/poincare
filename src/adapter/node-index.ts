export type GraphIdOf = (node: unknown) => string | null

/** Rebuilt once after each hypertree data load — O(1) lookup by graph id. */
export class GraphNodeIndex {
  private byId = new Map<string, unknown>()

  rebuild(ht: { data?: { each: (fn: (n: unknown) => void) => void } }, graphIdOf: GraphIdOf): void {
    this.byId.clear()
    if (!ht?.data) return
    ht.data.each((n: unknown) => {
      const id = graphIdOf(n)
      if (id) this.byId.set(id, n)
    })
  }

  get(id: string): unknown | null {
    return this.byId.get(id) ?? null
  }

  get size(): number {
    return this.byId.size
  }

  forEach(fn: (node: unknown, id: string) => void): void {
    for (const [id, node] of this.byId) fn(node, id)
  }
}