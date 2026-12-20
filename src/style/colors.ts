const NAMED = new Set([
  'aliceblue',
  'antiquewhite',
  'aqua',
  'aquamarine',
  'azure',
  'beige',
  'bisque',
  'black',
  'blanchedalmond',
  'blue',
  'blueviolet',
  'brown',
  'burlywood',
  'cadetblue',
  'chartreuse',
  'chocolate',
  'coral',
  'cornflowerblue',
  'cornsilk',
  'crimson',
  'cyan',
  'darkblue',
  'darkcyan',
  'darkgoldenrod',
  'darkgray',
  'darkgreen',
  'darkgrey',
  'darkkhaki',
  'darkmagenta',
  'darkolivegreen',
  'darkorange',
  'darkorchid',
  'darkred',
  'darksalmon',
  'darkseagreen',
  'darkslateblue',
  'darkslategray',
  'darkslategrey',
  'darkturquoise',
  'darkviolet',
  'deeppink',
  'deepskyblue',
  'dimgray',
  'dimgrey',
  'dodgerblue',
  'firebrick',
  'floralwhite',
  'forestgreen',
  'fuchsia',
  'gainsboro',
  'ghostwhite',
  'gold',
  'goldenrod',
  'gray',
  'green',
  'greenyellow',
  'grey',
  'honeydew',
  'hotpink',
  'indianred',
  'indigo',
  'ivory',
  'khaki',
  'lavender',
  'lavenderblush',
  'lawngreen',
  'lemonchiffon',
  'lightblue',
  'lightcoral',
  'lightcyan',
  'lightgoldenrodyellow',
  'lightgray',
  'lightgreen',
  'lightgrey',
  'lightpink',
  'lightsalmon',
  'lightseagreen',
  'lightskyblue',
  'lightslategray',
  'lightslategrey',
  'lightsteelblue',
  'lightyellow',
  'lime',
  'limegreen',
  'linen',
  'magenta',
  'maroon',
  'mediumaquamarine',
  'mediumblue',
  'mediumorchid',
  'mediumpurple',
  'mediumseagreen',
  'mediumslateblue',
  'mediumturquoise',
  'mediumvioletred',
  'midnightblue',
  'mintcream',
  'mistyrose',
  'moccasin',
  'navajowhite',
  'navy',
  'oldlace',
  'olive',
  'olivedrab',
  'orange',
  'orangered',
  'orchid',
  'palegoldenrod',
  'palegreen',
  'paleturquoise',
  'palevioletred',
  'papayawhip',
  'peachpuff',
  'peru',
  'pink',
  'plum',
  'powderblue',
  'purple',
  'rebeccapurple',
  'red',
  'rosybrown',
  'royalblue',
  'saddlebrown',
  'salmon',
  'sandybrown',
  'seagreen',
  'seashell',
  'sienna',
  'silver',
  'skyblue',
  'slateblue',
  'slategray',
  'slategrey',
  'snow',
  'steelblue',
  'tan',
  'teal',
  'thistle',
  'tomato',
  'turquoise',
  'violet',
  'wheat',
  'white',
  'whitesmoke',
  'yellow',
  'yellowgreen',
  'transparent',
  'currentcolor',
])

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FUNC = /^(rgb|rgba|hsl|hsla)\(\s*[\d.%\s,/+-]+\s*\)$/i

const UNSAFE_STYLE_PATTERN = /url\s*\(|expression\s*\(|javascript:/i

export function containsUnsafeStyleSubstring(value: string): boolean {
  return UNSAFE_STYLE_PATTERN.test(value)
}

export function isSafeCssColor(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const s = value.trim()
  if (!s.length || s.length > 120) return false
  if (containsUnsafeStyleSubstring(s)) return false
  const lower = s.toLowerCase()
  if (HEX.test(s)) return true
  if (FUNC.test(s)) return true
  if (NAMED.has(lower)) return true
  return false
}

export function sanitizeColor(value: unknown, fallback: string): string {
  return isSafeCssColor(value) ? value.trim() : fallback
}

export const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

export function assertSafeJsonKeys(obj: unknown, path = ''): void {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) assertSafeJsonKeys(obj[i], `${path}[${i}]`)
    return
  }
  for (const key of Object.keys(obj as object)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) {
      throw new Error(`Unsafe JSON key at ${path || 'root'}: ${key}`)
    }
    assertSafeJsonKeys((obj as Record<string, unknown>)[key], path ? `${path}.${key}` : key)
  }
}