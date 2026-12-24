/** Minimal, escape-first inline Markdown for A2UI `Text` (no HTML, images or links). */

export function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function inline(escaped) {
  return escaped
    .replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/__([^_]+)__/gu, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/gu, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*)_/gu, '$1<em>$2</em>')
}

/**
 * Render simple inline Markdown to sanitised HTML. Everything is HTML-escaped
 * before formatting markers are interpreted, so model text cannot inject tags.
 */
export function renderInlineMarkdown(text) {
  const source = String(text ?? '')
  const parts = source.split(/(`[^`]*`)/gu)
  return parts.map(part => {
    if (part.length >= 2 && part.startsWith('`') && part.endsWith('`')) {
      return `<code>${escapeHtml(part.slice(1, -1))}</code>`
    }
    return inline(escapeHtml(part)).replaceAll('\n', '<br>')
  }).join('')
}
