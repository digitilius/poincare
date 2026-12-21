import type { PoincareHubPolicy } from '@digitilius/poincare'

export const springH4HubPolicy: PoincareHubPolicy = {
  isHub({ node, undirectedDegree }) {
    if (node.id.startsWith('org.springframework.lang.')) return true
    if (undirectedDegree >= 150) return true
    return false
  },
}