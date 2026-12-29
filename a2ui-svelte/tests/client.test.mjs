/**
 * Loads the generated DSH client bundle against the host contracts it uses:
 * the browser module loader, slot registration, the custom element registry
 * and the session remote used to send A2UI actions into the chat.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const bundle = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8')

function loadBundle() {
  const loaded = []
  const defined = []
  class Node {}
  class Element extends Node {}
  class HTMLElement extends Element {}
  class Text extends Node {}
  class Comment extends Node {}
  class DocumentFragment extends Node {}
  for (const property of ['firstChild', 'nextSibling']) {
    Object.defineProperty(Node.prototype, property, { get: () => null, configurable: true })
  }
  const document = { documentElement: { lang: 'ja' }, createElement: () => ({ style: {} }) }
  const context = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    URL,
    Intl,
    crypto: { randomUUID: () => '00000000-0000-4000-8000-000000000001' },
    navigator: { language: 'ja-JP' },
    document,
    window: { __ModuleLoader__: { load: entry => loaded.push(entry) }, document, open: () => {} },
    Node,
    HTMLElement,
    Element,
    Text,
    Comment,
    DocumentFragment,
    customElements: {
      get: name => defined.find(entry => entry.name === name)?.ctor,
      define: (name, ctor) => defined.push({ name, ctor }),
    },
  })
  vm.runInContext(bundle, context, { filename: 'dist/client.js' })
  return { loaded, defined, document }
}

function fakeReact() {
  // One fence instance, with one hook of each kind. Commit refs before effects.
  const ref = { current: null }
  let callback, callbackDeps, effectDeps, pending, cleanup
  const changed = (prev, next) => !prev || !next || prev.length !== next.length
    || next.some((value, i) => !Object.is(value, prev[i]))
  return {
    render(Fence, props, host) {
      const result = Fence(props)
      ref.current = null
      if (result?.props?.ref) result.props.ref.current = host
      if (pending) {
        cleanup?.()
        cleanup = pending()
        pending = undefined
      }
      return result
    },
    React: {
      createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
      useRef() { return ref },
      useCallback(fn, deps) {
        if (changed(callbackDeps, deps)) callback = fn
        callbackDeps = deps
        return callback
      },
      useEffect(fn, deps) {
        if (changed(effectDeps, deps)) pending = fn
        effectDeps = deps
      },
    },
  }
}

function mountPlugin(bundleApi, react = fakeReact()) {
  const registrations = []
  const entry = bundleApi.loaded.find(item => item.id === '@local/a2ui-svelte')
  assert.ok(entry, 'bundle registers module @local/a2ui-svelte')
  const plugin = entry.factory(name => name === 'react' ? react.React : (() => { throw new Error(`unexpected module ${name}`) })())
  const prompts = []
  const remote = {
    session: { prompt: async (request) => { prompts.push(request); return { ok: true, value: { accepted: true } } } },
  }
  const slots = {
    inject(owner, callback) { registrations.push({ owner, ...callback() }) },
    register(options, component) { return { options, component } },
  }
  plugin.apply({ slots, remote })
  return { plugin, registrations, prompts, remote, react }
}

test('the bundle defines the surface element and registers the a2ui fence layer', () => {
  const api = loadBundle()
  assert.equal(api.loaded.length, 1)
  const { registrations } = mountPlugin(api)
  assert.ok(api.defined.some(item => item.name === 'a2ui-svelte-surface'), 'custom element registered on apply')
  assert.equal(registrations.length, 1)
  assert.equal(registrations[0].owner, 'conversation.chat.markdown.fence')
  assert.equal(registrations[0].options.name, 'conversation.chat.markdown.fence')
  assert.equal(registrations[0].options.key, 'a2ui')
  assert.equal(registrations[0].options.id, '@local/a2ui-svelte/a2ui')
})

test('settling a streaming fence binds actions in the same session and detaches on resume', async () => {
  const { registrations, react, prompts } = mountPlugin(loadBundle())
  const Fence = registrations[0].component
  const props = { code: '{"x":1}', children: 'CODE', sessionId: 's1' }
  const host = { setAttribute() {} }
  assert.equal(react.render(Fence, { ...props, streaming: true }), 'CODE')
  const settled = react.render(Fence, { ...props, streaming: false }, host)
  assert.equal(settled.type, 'a2ui-svelte-surface')
  assert.equal(settled.props['data-a2ui'], props.code)
  assert.equal(typeof host.onAction, 'function')
  await host.onAction({ name: 'hello' })
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].sessionId, 's1')
  assert.equal(prompts[0].mode, 'queue')

  react.render(Fence, { ...props, streaming: true })
  assert.equal(host.onAction, null)
  const next = { setAttribute() {} }
  react.render(Fence, { ...props, streaming: false }, next)
  await next.onAction({ name: 'again' })
  assert.equal(prompts.length, 2)
})

test('a button action becomes a queued user message in the open session', async () => {
  const api = loadBundle()
  const react = fakeReact()
  const { registrations, prompts } = mountPlugin(api, react)
  const host = { attrs: {}, setAttribute(name, value) { this.attrs[name] = value } }
  react.render(registrations[0].component, { code: '{}', streaming: false, children: 'CODE', sessionId: 'session-123' }, host)
  assert.equal(typeof host.onAction, 'function')
  await host.onAction({ name: 'hello', userMessage: 'Hi there', context: { name: 'Ada', n: 2 } })
  assert.equal(prompts.length, 1)
  const request = prompts[0]
  assert.equal(request.sessionId, 'session-123')
  assert.equal(request.mode, 'queue')
  assert.equal(request.requestId, '00000000-0000-4000-8000-000000000001')
  assert.equal(typeof request.clientTimeZone, 'string')
  assert.equal(request.content.length, 1)
  assert.equal(request.content[0].type, 'text')
  const text = request.content[0].text
  assert.match(text, /event "hello"/)
  assert.match(text, /Hi there/)
  assert.match(text, /"name":"Ada"/)
  assert.match(text, /"n":2/)
  assert.equal(host.attrs.lang, 'ja')
})

test('a refused action message surfaces the host error', async () => {
  const api = loadBundle()
  const react = fakeReact()
  const { registrations, remote } = mountPlugin(api, react)
  remote.session.prompt = async () => ({ ok: false, error: { message: 'session is read-only' } })
  const host = { setAttribute() {} }
  react.render(registrations[0].component, { code: '{}', streaming: false, children: 'CODE', sessionId: 's' }, host)
  await assert.rejects(host.onAction({ name: 'x', context: {} }), /session is read-only/)
})

test('the custom element fails visibly on invalid JSON', () => {
  const api = loadBundle()
  mountPlugin(api)
  const { ctor } = api.defined.find(item => item.name === 'a2ui-svelte-surface')
  assert.deepEqual(Array.from(ctor.observedAttributes), ['data-a2ui', 'lang'])
  const appended = []
  const root = {
    replaceChildren() { appended.length = 0 },
    append(...nodes) { appended.push(...nodes) },
  }
  const made = []
  api.document.createElement = tag => ({
    tag,
    style: {},
    textContent: '',
    className: '',
    append(...nodes) { made.push({ tag, nodes }) },
  })
  const element = Object.create(ctor.prototype)
  element.shadowRoot = root
  element.attrs = { 'data-a2ui': '{oops' }
  element.getAttribute = name => element.attrs[name]
  element.attachShadow = () => root
  element.dispatchEvent = () => true
  element.render()
  const container = appended[appended.length - 1]
  assert.equal(container.className, 'a2ui-host')
  const failure = made.find(item => item.tag === 'div' && item.nodes.length === 2)
  assert.ok(failure, 'failure title and source were appended to the host container')
  assert.equal(failure.nodes[0].className, 'a2ui-fail')
  assert.match(failure.nodes[0].textContent, /not valid JSON/i)
  assert.equal(failure.nodes[1].textContent, '{oops')
})
