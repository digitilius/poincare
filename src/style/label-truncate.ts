/** Truncate label text to at most `maxChars` Unicode code points (surrogate-pair safe). */
export function truncateLabelText(text: string, maxChars: number): string {
  const chars = Array.from(text)
  if (chars.length <= maxChars) return text
  return `${chars.slice(0, maxChars).join('')}…`
}