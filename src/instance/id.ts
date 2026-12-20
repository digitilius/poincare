let counter = 0

export function createInstanceId(): string {
  counter += 1
  const rand = Math.random().toString(36).slice(2, 8)
  return `pnc-${counter}-${rand}`
}