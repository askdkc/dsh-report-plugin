import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildPointer, childPointer, deletePointer, getPointer, normalizePointer, parsePointer,
  resolvePointer, setPointer,
} from '../renderer/src/pointer.js'
import { A2uiError, buildState, createState, parseFence, reduce, setData } from '../renderer/src/protocol.js'
import { bindingPointer, evaluateChecks, interpolateString, resolveOr, resolveValue } from '../renderer/src/evaluate.js'
import { createFunctions, toBoolean, toDisplayString, toNumber } from '../renderer/src/functions.js'

const catalogId = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'

function surface(components, dataModel = {}) {
  return {
    version: '1.0',
    createSurface: { surfaceId: 'main', catalogId, components, dataModel },
  }
}

test('pointers normalise, escape and resolve against a scope', () => {
  assert.equal(normalizePointer('/a//b/'), '/a/b')
  assert.equal(normalizePointer('.'), '')
  assert.equal(normalizePointer('/'), '')
  assert.deepEqual(parsePointer('/a~1b/~0c'), ['a/b', '~c'])
  assert.equal(buildPointer(['a/b', '~c']), '/a~1b/~0c')
  assert.equal(resolvePointer('/items/0', 'name'), '/items/0/name')
  assert.equal(resolvePointer('/items/0', '/company'), '/company')
  assert.equal(resolvePointer('/items/0', ''), '/items/0')
  assert.equal(childPointer('/items', 'a/b'), '/items/a~1b')
})

test('pointer get, immutable set and delete', () => {
  const root = { a: { b: [1, { c: 'x' }] } }
  assert.equal(getPointer(root, '/a/b/1/c'), 'x')
  assert.equal(getPointer(root, '/a/b/9/c'), undefined)
  assert.equal(getPointer(root, '/a/b/length'), undefined)
  const next = setPointer(root, '/a/b/0', 5)
  assert.equal(getPointer(next, '/a/b/0'), 5)
  assert.equal(getPointer(root, '/a/b/0'), 1)
  const created = setPointer(root, '/new/deep/value', true)
  assert.equal(getPointer(created, '/new/deep/value'), true)
  assert.equal(getPointer(root, '/new'), undefined)
  const removed = deletePointer(root, '/a/b/1/c')
  assert.equal(getPointer(removed, '/a/b/1/c'), undefined)
  assert.equal(getPointer(root, '/a/b/1/c'), 'x')
})

test('reduce applies createSurface with inline components and dataModel', () => {
  const { state, errors } = buildState([surface([
    { id: 'root', component: 'Text', text: { '@path': '/hi' } },
  ], { hi: 'hello' })])
  assert.deepEqual(errors, [])
  assert.equal(state.surfaces.main.dataModel.hi, 'hello')
  assert.equal(state.surfaces.main.components.root.component, 'Text')
  assert.equal(state.surfaces.main.catalogId, catalogId)
})

test('reduce upserts components, updates data, deletes surfaces and is pure', () => {
  const initial = buildState([surface([{ id: 'root', component: 'Text', text: 'a' }])]).state
  const updated = reduce(initial, { version: '1.0', updateComponents: { surfaceId: 'main', components: [{ id: 'root', component: 'Text', text: 'b' }, { id: 'other', component: 'Divider' }] } })
  assert.equal(updated.surfaces.main.components.root.text, 'b')
  assert.equal(updated.surfaces.main.components.other.component, 'Divider')
  assert.equal(initial.surfaces.main.components.root.text, 'a')
  assert.deepEqual(updated.surfaces.main.componentOrder, ['root', 'other'])

  const withData = reduce(updated, { updateDataModel: { surfaceId: 'main', path: '/user/name', value: 'Jane' } })
  assert.deepEqual(withData.surfaces.main.dataModel, { user: { name: 'Jane' } })
  const removed = reduce(withData, { updateDataModel: { surfaceId: 'main', path: '/user/name', value: null } })
  assert.deepEqual(removed.surfaces.main.dataModel, { user: {} })
  const replaced = reduce(withData, { updateDataModel: { surfaceId: 'main', value: { fresh: 1 } } })
  assert.deepEqual(replaced.surfaces.main.dataModel, { fresh: 1 })

  const deleted = reduce(replaced, { deleteSurface: { surfaceId: 'main' } })
  assert.deepEqual(deleted.order, [])
  assert.equal(deleted.surfaces.main, undefined)
  assert.equal(reduce(deleted, { deleteSurface: { surfaceId: 'missing' } }), deleted)
})

test('reduce reports protocol violations with A2UI codes', () => {
  assert.throws(() => reduce(createState(), { createSurface: { surfaceId: '' } }), A2uiError)
  const state = buildState([surface([])]).state
  assert.throws(() => reduce(state, { createSurface: { surfaceId: 'main' } }), error => error.code === 'INTEGRITY_ERROR')
  assert.throws(() => reduce(state, { updateComponents: { surfaceId: 'nope', components: [] } }), error => error.code === 'SURFACE_NOT_FOUND')
  assert.throws(() => reduce(state, { updateComponents: { surfaceId: 'main', components: [{ id: 's', component: 'Surface' }] } }), error => error.code === 'VALIDATION_FAILED')
  assert.throws(() => reduce(state, { version: '0.9', deleteSurface: { surfaceId: 'main' } }), error => error.code === 'UNSUPPORTED_VERSION')
  assert.throws(() => reduce(state, { updateDataModel: { surfaceId: 'main' } }), error => error.code === 'VALIDATION_FAILED')
  assert.throws(() => reduce(state, { createSurface: { surfaceId: 'x' }, deleteSurface: { surfaceId: 'main' } }), error => error.code === 'VALIDATION_FAILED')
})

test('parseFence accepts one envelope, an array and a messages wrapper', () => {
  assert.equal(parseFence('{"version":"1.0","deleteSurface":{"surfaceId":"a"}}').length, 1)
  assert.equal(parseFence('[{"deleteSurface":{"surfaceId":"a"}},{"deleteSurface":{"surfaceId":"b"}}]').length, 2)
  assert.equal(parseFence('{"messages":[{"deleteSurface":{"surfaceId":"a"}}]}').length, 1)
  assert.throws(() => parseFence('{oops'), error => error.code === 'INVALID_JSON')
})

test('buildState keeps valid parts when one message fails', () => {
  const { state, errors } = buildState([
    surface([{ id: 'root', component: 'Text', text: 'ok' }]),
    { updateComponents: { surfaceId: 'missing', components: [] } },
    { updateDataModel: { surfaceId: 'main', path: '/x', value: 1 } },
  ])
  assert.equal(errors.length, 1)
  assert.equal(errors[0].code, 'SURFACE_NOT_FOUND')
  assert.equal(state.surfaces.main.dataModel.x, 1)
})

test('setData writes a nested value immutably', () => {
  const { state } = buildState([surface([], { form: { name: 'a' } })])
  const next = setData(state, 'main', '/form/name', 'b')
  assert.equal(next.surfaces.main.dataModel.form.name, 'b')
  assert.equal(state.surfaces.main.dataModel.form.name, 'a')
})

function evalCtx(state, extra = {}) {
  return { surface: state.surfaces.main, scopePath: '', locale: 'en-US', openUrl() {}, ...extra }
}

test('bindings resolve absolute and scope-relative paths', () => {
  const { state } = buildState([surface([], {
    company: 'Acme',
    employees: [{ name: 'Alice', 'a/b': 'slash' }, { name: 'Bob' }],
  })])
  const scope = { scopePath: '/employees/0' }
  assert.equal(resolveValue({ '@path': 'name' }, evalCtx(state, scope)), 'Alice')
  assert.equal(resolveValue({ '@path': '/company' }, evalCtx(state, scope)), 'Acme')
  assert.equal(resolveValue({ '@path': 'a~1b' }, evalCtx(state, scope)), 'slash')
  assert.equal(resolveValue({ '@path': '/missing' }, evalCtx(state)), undefined)
  assert.equal(bindingPointer({ '@path': 'name' }, evalCtx(state, scope)), '/employees/0/name')
  assert.equal(bindingPointer('literal', evalCtx(state, scope)), null)
})

test('plain objects resolve nested bindings and @@ escapes, reject unknown directives', () => {
  const { state } = buildState([surface([], { n: 3 })])
  const ctx = evalCtx(state)
  assert.deepEqual(resolveValue({ a: { '@path': '/n' }, 'list': [{ '@call': 'required', args: { value: 'x' } }] }, ctx), { a: 3, list: [{ valid: true }] })
  assert.deepEqual(resolveValue({ '@@path': 'literal' }, ctx), { '@path': 'literal' })
  assert.throws(() => resolveValue({ '@nope': 1 }, ctx), error => error.code === 'EXPRESSION_ERROR')
  assert.equal(resolveOr({ '@call': 'missing' }, ctx, 'fallback'), 'fallback')
})

test('functions: validation and logic', () => {
  const ctx = { surface: { dataModel: {} }, scopePath: '', locale: 'en-US', openUrl() {}, interpolate: t => t }
  const f = createFunctions('en-US')
  assert.equal(f.required({ value: '' }).valid, false)
  assert.equal(f.required({ value: 'x' }).valid, true)
  assert.equal(f.required({ value: [] }).valid, false)
  assert.equal(f.required({ value: 0 }).valid, true)
  assert.equal(f.email({ value: 'a@b.co' }).valid, true)
  assert.equal(f.email({ value: 'nope' }).valid, false)
  assert.equal(f.length({ value: 'abc', min: 2, max: 3 }).valid, true)
  assert.equal(f.length({ value: 'a', min: 2 }).valid, false)
  assert.equal(f.numeric({ value: '5', min: 1, max: 4 }).valid, false)
  assert.equal(f.numeric({ value: '3', min: 1, max: 4 }).valid, true)
  assert.equal(f.regex({ value: 'abc123', pattern: '^[a-z]+\\d+$' }).valid, true)
  assert.throws(() => f.regex({ value: 'a', pattern: '(a+)+$' }), error => error.code === 'EXPRESSION_ERROR')
  assert.equal(f.and({ values: [true, { valid: false }] }), false)
  assert.equal(f.or({ values: ['false', { valid: true }] }), true)
  assert.equal(f.not({ value: 'true' }), false)
  assert.equal(toBoolean('TRUE'), true)
  assert.equal(toBoolean('yes'), false)
  assert.equal(toBoolean(0), false)
  assert.equal(toBoolean(2), true)
  assert.equal(toNumber('2.5'), 2.5)
  assert.equal(toNumber(''), Number.NaN)
  assert.equal(toDisplayString({ a: 1 }), '{"a":1}')
  assert.equal(ctx.locale, 'en-US')
})

test('functions: number, currency, date, pluralize formatting', () => {
  const f = createFunctions('en-US')
  assert.equal(f.formatNumber({ value: 1234.567, decimals: 1 }), '1,234.6')
  assert.equal(f.formatNumber({ value: 1234, grouping: false }), '1234')
  assert.equal(f.formatNumber({ value: 'abc' }), '')
  assert.equal(f.formatCurrency({ value: 12, currency: 'USD' }), '$12.00')
  assert.equal(f.formatCurrency({ value: 12, currency: 'JPY', decimals: 0 }), '¥12')
  assert.equal(f.formatDate({ value: '2026-03-01', format: 'yyyy-MM-dd EEEE' }), '2026-03-01 Sunday')
  assert.equal(f.formatDate({ value: '2026-03-01T15:04:05Z', format: "yyyy/MM/dd HH:mm 'UTC'" }), '2026/03/01 15:04 UTC')
  assert.equal(f.formatDate({ value: 'not a date', format: 'yyyy' }), '')
  assert.equal(f.pluralize({ value: 1, one: 'item', other: 'items' }), 'item')
  assert.equal(f.pluralize({ value: 2, one: 'item', other: 'items' }), 'items')
  assert.equal(f.pluralize({ value: 0, zero: 'none', other: 'items' }), 'none')
})

test('formatString interpolates paths, nested functions and escapes', () => {
  const state = buildState([surface([], { name: 'Ada', items: [{ price: 4.5 }], count: 2 })]).state
  const ctx = evalCtx(state, { scopePath: '/items/0', index: 0 })
  const f = createFunctions('en-US')
  const call = (template) => resolveValue({ '@call': 'formatString', args: { value: template } }, ctx)
  assert.equal(call('Hello, ${/name}!'), 'Hello, Ada!')
  assert.equal(call('Price ${formatCurrency(value:${price}, currency:\'USD\')}'), 'Price $4.50')
  assert.equal(call('#${@index(offset: 1)} / ${/count}'), '#1 / 2')
  assert.equal(call('escaped \\${not an expression}'), 'escaped ${not an expression}')
  assert.equal(call('${/missing}'), '')
  assert.equal(interpolateString('${formatNumber(value: 1234, decimals: 0)}', ctx), '1,234')
  assert.equal(f.formatString({ value: 'x' }, { ...ctx, interpolate: t => interpolateString(t, ctx) }), 'x')
})

test('@index is rejected outside a list template', () => {
  const state = buildState([surface([], {})]).state
  const ctx = evalCtx(state)
  assert.throws(() => resolveValue({ '@call': '@index' }, ctx), error => error.code === 'EXPRESSION_ERROR')
  assert.equal(resolveValue({ '@call': '@index' }, { ...ctx, index: 2 }), 2)
  assert.equal(resolveValue({ '@call': '@index', args: { offset: 1 } }, { ...ctx, index: 2 }), 3)
})

test('openUrl needs a user gesture and only receives the resolved URL', () => {
  const opened = []
  const state = buildState([surface([], { url: 'https://example.com' })]).state
  const ctx = evalCtx(state, { openUrl: url => opened.push(url) })
  assert.throws(() => resolveValue({ '@call': 'openUrl', args: { url: { '@path': '/url' } } }, ctx), error => error.code === 'EXPRESSION_ERROR')
  resolveValue({ '@call': 'openUrl', args: { url: { '@path': '/url' } } }, { ...ctx, userGesture: true })
  assert.deepEqual(opened, ['https://example.com'])
})

test('checks override messages by condition kind and treat boolean false as invalid', () => {
  const state = buildState([surface([], {
    email: 'a@b.co', bad: 'nope',
    bindingWithMessage: { valid: false, message: 'from binding' },
    bindingWithoutMessage: { valid: false },
  })]).state
  const ctx = evalCtx(state)
  const failing = evaluateChecks([
    { condition: { '@call': 'required', args: { value: { '@path': '/email' } } } },
    { condition: { '@call': 'email', args: { value: { '@path': '/bad' } } }, message: 'override' },
    { condition: { '@call': 'not', args: { value: true } }, message: 'must be false' },
  ], ctx)
  assert.equal(failing.length, 2)
  assert.equal(failing[0].message, 'override')
  assert.equal(failing[1].message, 'must be false')
  const bindingResult = evaluateChecks([
    { condition: { '@path': '/bindingWithMessage' }, message: 'fallback' },
    { condition: { '@path': '/bindingWithoutMessage' }, message: 'fallback' },
  ], ctx)
  assert.equal(bindingResult.length, 2)
  assert.equal(bindingResult[0].message, 'from binding')
  assert.equal(bindingResult[1].message, 'fallback')
  assert.equal(evaluateChecks([{ condition: { '@path': '/email' } }], ctx).length, 1)
})
