/**
 * A small Markdown renderer for the prose between blocks.
 *
 * The report body is ordinary Markdown produced by a model. In the DSH client
 * the host's own renderer formats it; this one exists so the same document
 * works as a standalone page, where no host renderer is available.
 *
 * It is deliberately not a CommonMark implementation. It covers what reports
 * actually contain — headings, paragraphs, lists, tables, fenced code,
 * blockquotes, rules, and inline code/bold/italic/strike/links — and escapes
 * everything else, so unsupported syntax shows as text rather than broken HTML.
 *
 * Nothing model-written is ever interpolated as HTML: the string built here is
 * assembled from escaped text only.
 */

/** Escape text for HTML. */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;')
}

/** Only absolute http(s) URLs become links. */
function safeHref(url) {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

/**
 * Render inline Markdown inside one block of text.
 *
 * Code spans are extracted before anything else so their contents are never
 * emphasised or linked, then links and emphasis are applied to what remains.
 * @param {string} text - a run of inline Markdown.
 * @returns {string} escaped HTML with the supported constructs applied.
 */
export function renderInline(text) {
  const protectedFragments = []
  const hold = (html) => {
    protectedFragments.push(html)
    return `\u0000${protectedFragments.length - 1}\u0000`
  }
  // Code spans first: their content is literal.
  let working = String(text).replace(/\u0000/gu, '\ufffd').replace(/`([^`\n]+)`/gu, (_match, code) => hold(`<code>${escapeHtml(code)}</code>`))
  // Then links, so their labels can still carry emphasis.
  working = working.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/gu, (_match, label, href) => {
    const inner = renderInline(label)
    const safe = safeHref(href)
    if (safe === undefined) return inner
    return hold(`<a href="${escapeHtml(safe)}" target="_blank" rel="noreferrer noopener">${inner}</a>`)
  })
  let html = escapeHtml(working)
    .replace(/\*\*([^*\n]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\*)/gu, '<em>$1</em>')
    .replace(/~~([^~\n]+)~~/gu, '<del>$1</del>')
  html = html.replace(/\u0000(\d+)\u0000/gu, (_match, index) => protectedFragments[Number(index)])
  return html
}

/** Split a table row into its cells. */
function cellsOf(row) {
  return row.trim().replace(/^\|/u, '').replace(/\|$/u, '').split('|').map(cell => cell.trim())
}

/**
 * Render a Markdown document to HTML.
 * @param {string} markdown - the prose between blocks.
 * @returns {string} the rendered HTML.
 */
export function renderMarkdown(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n/gu, '\n').split('\n')
  const out = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]

    if (line.trim() === '') {
      index += 1
      continue
    }

    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line)) {
      out.push('<hr>')
      index += 1
      continue
    }

    if (/^\s*```/u.test(line)) {
      const language = line.replace(/^\s*```/u, '').trim()
      const body = []
      index += 1
      while (index < lines.length && !/^\s*```/u.test(lines[index])) {
        body.push(lines[index])
        index += 1
      }
      index += 1
      const attribute = language === '' ? '' : ` data-language="${escapeHtml(language)}"`
      out.push(`<pre><code${attribute}>${escapeHtml(body.join('\n'))}</code></pre>`)
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/u.exec(line)
    if (heading !== null) {
      const level = heading[1].length
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`)
      index += 1
      continue
    }

    if (/^\s*>/u.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/u.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*> ?/u, ''))
        index += 1
      }
      out.push(`<blockquote>${renderMarkdown(quote.join('\n'))}</blockquote>`)
      continue
    }

    // A table is a header row, a delimiter row, then data rows.
    if (/^\s*\|/u.test(line) && index + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/u.test(lines[index + 1])) {
      const header = cellsOf(line)
      const body = []
      index += 2
      while (index < lines.length && /^\s*\|/u.test(lines[index])) {
        body.push(cellsOf(lines[index]))
        index += 1
      }
      const head = header.map(cell => `<th>${renderInline(cell)}</th>`).join('')
      const rows = body.map(row => `<tr>${row.map(cell => `<td>${renderInline(cell)}</td>`).join('')}</tr>`).join('')
      out.push(`<div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`)
      continue
    }

    const ordered = /^\s*\d+\.\s+/u.test(line)
    if (ordered || /^\s*[-*+]\s+/u.test(line)) {
      const pattern = ordered ? /^\s*\d+\.\s+(.*)$/u : /^\s*[-*+]\s+(.*)$/u
      const items = []
      while (index < lines.length && pattern.test(lines[index])) {
        const text = pattern.exec(lines[index])[1]
        items.push({ text, nested: [] })
        index += 1
        // A fenced block or an indented continuation belongs to the last item.
        while (index < lines.length && /^\s{2,}\S/u.test(lines[index])) {
          items.at(-1).nested.push(lines[index].replace(/^\s{2}/u, ''))
          index += 1
        }
      }
      const tag = ordered ? 'ol' : 'ul'
      const body = items.map((item) => {
        const nested = item.nested.length > 0 ? renderMarkdown(item.nested.join('\n')) : ''
        return `<li>${renderInline(item.text)}${nested}</li>`
      }).join('')
      out.push(`<${tag}>${body}</${tag}>`)
      continue
    }

    // Everything else is a paragraph, ended by a blank line or a block start.
    const paragraph = [line]
    index += 1
    while (index < lines.length && lines[index].trim() !== ''
      && !/^(#{1,6})\s+/u.test(lines[index]) && !/^\s*```/u.test(lines[index])
      && !/^\s*[-*+]\s+/u.test(lines[index]) && !/^\s*\d+\.\s+/u.test(lines[index])
      && !/^\s*[|>]/u.test(lines[index]) && !/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(lines[index])) {
      paragraph.push(lines[index])
      index += 1
    }
    out.push(`<p>${renderInline(paragraph.join('\n'))}</p>`)
  }
  return out.join('\n')
}
