/**
 * Loads the generated Client bundle against the DSH 0.3 Client contracts the
 * plugin uses: the module loader, slot registration options, the locale
 * service, and the right-sidebar tab service. The shipped bundle is the unit,
 * so a stale build or a changed import specifier fails here.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const bundle = readFileSync(new URL('../report-client.js', import.meta.url), 'utf8')
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

function loadClient() {
  const loaded = []
  const definedElements = []
  class Element {}
  class Node {}
  class Text extends Node {}
  class Comment extends Node {}
  class DocumentFragment extends Node {}
  class HTMLElement extends Element {}
  for (const [property, getter] of [['firstChild', () => null], ['nextSibling', () => null]]) {
    Object.defineProperty(Node.prototype, property, { get: getter, configurable: true })
  }
  const document = {
    createElement: () => ({ style: {} }),
    createTextNode: () => ({}),
    createComment: () => ({}),
    createDocumentFragment: () => ({}),
    getElementById: () => null,
    querySelector: () => null,
    documentElement: { lang: 'en', style: {} },
  }
  const context = vm.createContext({
    URL,
    setTimeout,
    clearTimeout,
    console,
    Element,
    Node,
    Text,
    Comment,
    DocumentFragment,
    HTMLElement,
    document,
    navigator: { userAgent: 'Mozilla/5.0', maxTouchPoints: 0 },
    customElements: {
      get: name => definedElements.find(entry => entry.name === name)?.ctor,
      define: (name, ctor) => { definedElements.push({ name, ctor }) },
    },
    window: {
      document,
      matchMedia: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }),
      __ModuleLoader__: { load: registration => { loaded.push(registration) } },
    },
  })
  vm.runInContext(bundle, context)
  assert.equal(loaded.length, 1)
  return { registration: loaded[0], definedElements }
}

function createHost(ctx) {
  const registrations = []
  const tabTypes = []
  const dictionaryCalls = []
  const opened = []
  const effects = []
  const t = (key, vars) => vars === undefined ? key : `${key}:${JSON.stringify(vars)}`
  const slots = {
    inject: (name, callback) => callback(),
    register: (options, component) => {
      registrations.push({ options, component })
      return () => {}
    },
  }
  const services = {
    slots,
    locale: {
      register: (namespace, dictionaries) => {
        dictionaryCalls.push({ namespace, dictionaries })
        return () => {}
      },
      bind: () => t,
    },
    sidebarRightTabs: {
      register: definition => {
        tabTypes.push(definition)
        return () => {}
      },
    },
    sidebarRight: {
      openTab: kind => { opened.push(kind) },
    },
    effect: (fn, label) => {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
  }
  return {
    ctx: { ...ctx, ...services },
    registrations,
    tabTypes,
    dictionaryCalls,
    opened,
    effects,
  }
}

test('the shipped client registers against the DSH 0.3 module, slot and sidebar contracts', () => {
  const { registration, definedElements } = loadClient()
  assert.equal(registration.id, '@local/web-search-report')
  const meta = registration.meta()
  assert.equal(typeof meta.stylesheets['src/client/report.css'].text, 'function')
  assert.match(meta.stylesheets['src/client/report.css'].text(), /\.wsr_root/)

  const requested = []
  const React = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: value => [value, () => {}],
    useEffect: () => {},
    useMemo: fn => fn(),
    useRef: value => ({ current: value }),
  }
  const MarkdownText = function MarkdownText() {}
  const require = specifier => {
    requested.push(specifier)
    if (specifier === 'react') return React
    if (specifier === '@deepseek-ai/dsh-client-ui-primitives/client') return { MarkdownText }
    throw new Error(`unexpected runtime import: ${specifier}`)
  }
  const plugin = registration.factory(require)
  assert.deepEqual([...plugin.inject], ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'])
  assert.deepEqual(requested, ['react', '@deepseek-ai/dsh-client-ui-primitives/client'])

  const host = createHost()
  plugin.apply(host.ctx)

  assert.deepEqual(host.dictionaryCalls.map(call => call.namespace), ['webSearchReport'])
  assert.deepEqual(Object.keys(host.dictionaryCalls[0].dictionaries).sort(), ['en', 'ja', 'zh'])
  assert.deepEqual(definedElements.map(entry => entry.name), ['wsr-interactive-report'])

  const fences = host.registrations.filter(entry => entry.options.name === 'conversation.chat.markdown.fence')
  assert.deepEqual(fences.map(entry => entry.options.key), ['wsr-report', 'wsr-workflow', 'wsr-wait'])
  for (const fence of fences) {
    assert.equal(fence.options.locale, 'webSearchReport')
    assert.equal(fence.options.id, `@local/web-search-report/${fence.options.key}`)
  }

  const body = host.registrations.find(entry => entry.options.name === 'sidebar.right.pane.tab')
  const title = host.registrations.find(entry => entry.options.name === 'sidebar.right.pane.tab.title')
  assert.equal(body.options.key, '@local/web-search-report')
  assert.equal(title.options.key, '@local/web-search-report')

  const [tab] = host.tabTypes
  assert.equal(tab.id, '@local/web-search-report')
  assert.equal(tab.kind, 'webSearchReport')
  assert.equal(tab.priority, 'extension')
  assert.equal(tab.title(), 'tab.title')
  assert.deepEqual([...tab.guide].map(entry => [entry.id, entry.order]), [['report', 40]])

  const header = host.registrations.find(entry => entry.options.name === 'conversation.session.header.utilities')
  assert.equal(header.options.id, 'web-search-report')
  assert.equal(header.options.locale, 'webSearchReport')
  assert.equal(header.options.inject().openReport(), true)
  assert.deepEqual(host.opened, ['webSearchReport'])
})

test('a wsr-report template reaches the interactive renderer as a completed chat fence', () => {
  const { registration } = loadClient()
  const React = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  }
  const plugin = registration.factory(specifier => {
    if (specifier === 'react') return React
    if (specifier === '@deepseek-ai/dsh-client-ui-primitives/client') return { MarkdownText: function MarkdownText() {} }
    throw new Error(`unexpected runtime import: ${specifier}`)
  })
  const host = createHost()
  plugin.apply(host.ctx)
  const reportFence = host.registrations.find(entry => entry.options.key === 'wsr-report')
  const rendered = reportFence.component({
    code: JSON.stringify({
      template: 'bar', title: 'Bits per character', labels: ['Base16', 'Base64'],
      series: [{ name: 'bits', values: [4, 6] }],
    }),
    streaming: false,
    children: 'plain fallback',
    t: key => key,
  })
  assert.equal(rendered.type, 'div')
  assert.equal(rendered.props.className, 'wsr_answer')
  assert.match(rendered.props.dangerouslySetInnerHTML.__html,
    /^<wsr-interactive-report data-report="[\s\S]+"><\/wsr-interactive-report>$/)
  assert.ok(rendered.props.dangerouslySetInnerHTML.__html.includes('&quot;template&quot;:&quot;bar&quot;'))

  const streaming = reportFence.component({
    code: '{"template":"bar"}', streaming: true, children: 'plain fallback', t: key => key,
  })
  assert.equal(streaming, 'plain fallback')
  const malformed = reportFence.component({
    code: '{not json', streaming: false, children: 'plain fallback', t: key => key,
  })
  assert.equal(malformed, 'plain fallback')
  const legacy = host.registrations.find(entry => entry.options.key === 'wsr-wait').component({
    code: JSON.stringify({ checks: 10, seconds: 5, days: 200 }), streaming: false, children: null, t: key => key,
  })
  assert.equal(legacy.type, 'div')
  assert.match(legacy.props.dangerouslySetInnerHTML.__html, /class="wsr_wait"/)
})

test('the manifest declares the latest DSH release floor and both halves of the bundle', () => {
  assert.equal(packageJson.engines.dsh, '^0.2.3-alpha.3 || ^0.3.0-rc.4')
  assert.equal(packageJson.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(packageJson.dsh.client.platform, 'web')
})
