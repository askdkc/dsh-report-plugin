/** URL guards for model-authored media and link targets. */

const MEDIA_DATA = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]+$/iu

function parse(url, base) {
  try {
    return new URL(String(url).trim(), base)
  } catch {
    return null
  }
}

/** Accept only http(s), blob and inline raster image URLs for media elements. */
export function safeMediaUrl(url, base = 'https://invalid.local/') {
  const text = String(url ?? '').trim()
  if (text === '') return null
  if (MEDIA_DATA.test(text)) return text
  const parsed = parse(text, base)
  if (!parsed) return null
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:') return parsed.href
  return null
}

/** Accept only absolute or relative http(s) links for buttons that open a browser tab. */
export function safeLinkUrl(url, base) {
  const parsed = parse(url, base)
  if (!parsed) return null
  return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
}

/** SVG path data is placed in a `d` attribute; reject markup-significant characters. */
export function safeSvgPath(path) {
  const text = String(path ?? '').trim()
  if (text === '' || text.length > 4096) return null
  return /^[0-9a-zA-Z.,+\-\s()]*$/u.test(text) ? text : null
}
