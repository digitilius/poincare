import type { PoincareHubPolicy } from '@digitilius/poincare'

/** H4 default (`hubs=hide`): lang.* + degree ≥ 150 */
export const springH4HubPolicy: PoincareHubPolicy = {
  isHub({ node, undirectedDegree }) {
    if (node.id.startsWith('org.springframework.lang.')) return true
    if (undirectedDegree >= 150) return true
    return false
  },
}

/** H4+ additionally drops util.* with degree ≥ 50 */
export const springH4PlusHubPolicy: PoincareHubPolicy = {
  isHub(ctx) {
    if (springH4HubPolicy.isHub(ctx)) return true
    if (ctx.node.id.startsWith('org.springframework.util.') && ctx.undirectedDegree >= 50) return true
    return false
  },
}

export function hubPolicyForUrlMode(mode: string | null): PoincareHubPolicy | undefined {
  if (mode === 'hide-plus') return springH4PlusHubPolicy
  if (mode === 'hide') return springH4HubPolicy
  return undefined
}