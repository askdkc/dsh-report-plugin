/**
 * `a2ui-svelte-surface` custom element: parses an A2UI fence and mounts the
 * Svelte surface inside its own shadow root, so host styles stay untouched.
 */
import { mount, unmount } from 'svelte'
import A2uiSurface from './A2uiSurface.svelte'
import { buildState, parseFence } from './protocol.js'
import { stringsFor } from './strings.js'

/** The registered custom element name. */
export const TAG = 'a2ui-svelte-surface'

/**
 * Define the custom element once.
 * @param {string} styles - CSS installed into every instance's shadow root.
 * @returns {string} the tag name.
 */
export function registerA2uiSurface(styles) {
  if (customElements.get(TAG)) return TAG

  class A2uiSurfaceElement extends HTMLElement {
    static observedAttributes = ['data-a2ui', 'lang']

    constructor() {
      super()
      /** Optional host handler `(action) => Promise<void>`; DOM events are the fallback. */
      this.onAction = null
      this.component = undefined
    }

    connectedCallback() {
      this.render()
    }

    attributeChangedCallback(name, oldValue, newValue) {
      if (this.isConnected && oldValue !== newValue) this.render()
    }

    disconnectedCallback() {
      this.teardown()
    }

    teardown() {
      if (this.component !== undefined) {
        unmount(this.component)
        this.component = undefined
      }
    }

    render() {
      this.teardown()
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' })
      root.replaceChildren()
      const style = document.createElement('style')
      style.textContent = styles
      root.append(style)
      const container = document.createElement('div')
      container.className = 'a2ui-host'
      root.append(container)
      const source = this.getAttribute('data-a2ui') ?? ''
      const lang = this.getAttribute('lang') || document.documentElement.lang || navigator.language || 'en-US'
      try {
        const messages = parseFence(source)
        const { state, errors } = buildState(messages)
        this.component = mount(A2uiSurface, {
          target: container,
          props: {
            initialState: state,
            errors,
            locale: lang,
            onAction: async (action) => {
              if (typeof this.onAction === 'function') return this.onAction(action)
              this.dispatchEvent(new CustomEvent('a2ui-action', { detail: action, bubbles: true, composed: true }))
            },
          },
        })
      } catch (error) {
        const title = document.createElement('p')
        title.className = 'a2ui-fail'
        title.textContent = error?.message ?? String(error)
        const pre = document.createElement('pre')
        pre.className = 'a2ui-source'
        pre.textContent = source
        container.append(title, pre)
      }
    }
  }

  customElements.define(TAG, A2uiSurfaceElement)
  return TAG
}

/** Re-exported for hosts that show failure copy from outside the element. */
export { stringsFor }
