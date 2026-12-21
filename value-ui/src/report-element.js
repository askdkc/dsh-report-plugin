import { flushSync, mount, unmount } from 'svelte'
import ReportView from './components/ReportView.svelte'
import { highlight } from './lib/highlight.js'
import tokenColors from './code-colors.css?inline'
import { readReportDocument } from './lib/schema.js'

/** Each embedded report owns its controls, styles and chart lifecycle. */
export function register(styles) {
  const name = 'wsr-interactive-report'
  if (customElements.get(name)) return
  customElements.define(name, class extends HTMLElement {
    static observedAttributes = ['data-report']
    connectedCallback() { this.render() }
    attributeChangedCallback() { if (this.isConnected) this.render() }
    disconnectedCallback() {
      if (this.component) unmount(this.component)
      this.component = undefined
    }
    render() {
      this.disconnectedCallback()
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' })
      const style = document.createElement('style')
      style.textContent = styles
      root.replaceChildren(style)
      const source = this.getAttribute('data-report') ?? ''
      try {
        const report = readReportDocument(JSON.parse(source))
        this.component = mount(ReportView, { target: root, props: { report, locale: document.documentElement.lang || 'en', rtl: this.matches(':dir(rtl)') } })
        flushSync()
      } catch (error) {
        const reason = document.createElement('p')
        const original = document.createElement('pre')
        reason.textContent = error.message
        original.textContent = source
        root.append(reason, original)
      }
    }
  })
}

export { highlight, tokenColors }
