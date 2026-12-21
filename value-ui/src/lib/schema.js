/**
 * A JSON Schema subset, and the report document reader built on it.
 *
 * The document arrives from a model, so it is validated before anything reads
 * it. The supported keywords are the ones a report schema actually needs and
 * can be checked without a dependency: `type`, `enum`, `const`, `oneOf`,
 * `properties`, `required`, `additionalProperties`, `items`, `minItems`,
 * `maxItems`, `minLength`, `maxLength`, `minimum`, `maximum`, and a local
 * `$ref` into `$defs`. Unknown keywords are rejected at schema-compile time, so
 * a schema cannot silently promise a check it never makes.
 *
 * `format` is deliberately *not* validated: it is presentation metadata here
 * (`currency`, `percent`), and treating it as an assertion would reject valid
 * documents.
 */
import { readTemplate } from './templates.js'
import { DocumentProblem, readInputs, readDerived } from './model.js'

/** Keywords this validator implements. */
const KEYWORDS = new Set([
  '$schema', '$id', '$defs', '$ref', 'title', 'description', 'default', 'examples', 'deprecated',
  'type', 'enum', 'const', 'oneOf',
  'properties', 'required', 'additionalProperties', 'patternProperties',
  'items', 'minItems', 'maxItems', 'uniqueItems',
  'minLength', 'maxLength', 'pattern',
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
  'allOf', 'anyOf', 'not',
])

/** Keywords that are annotations only, and so are always allowed. */
const ANNOTATIONS = new Set(['$comment', 'format', 'readOnly', 'writeOnly', 'contentMediaType', 'contentEncoding'])

/**
 * Compile a schema once and check every keyword it uses is implemented.
 * @param {object} schema - the JSON Schema document.
 * @returns {object} the compiled schema (identical in shape; kept for symmetry).
 */
export function compileSchema(schema) {
  checkKeywords(schema, '#')
  return schema
}

/** Reject a schema keyword this validator would silently ignore. */
function checkKeywords(schema, path) {
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) {
    throw new TypeError(`schema at ${path} must be an object`)
  }
  for (const key of Object.keys(schema)) {
    if (!KEYWORDS.has(key) && !ANNOTATIONS.has(key)) {
      throw new TypeError(`schema keyword "${key}" at ${path} is not supported`)
    }
  }
  if (schema.properties !== undefined) {
    for (const [name, child] of Object.entries(schema.properties)) checkKeywords(child, `${path}.properties.${name}`)
  }
  if (schema.$defs !== undefined) {
    for (const [name, child] of Object.entries(schema.$defs)) checkKeywords(child, `${path}.$defs.${name}`)
  }
  if (schema.items !== undefined) checkKeywords(schema.items, `${path}.items`)
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties === 'object'
    && schema.additionalProperties !== null) {
    checkKeywords(schema.additionalProperties, `${path}.additionalProperties`)
  }
  if (Array.isArray(schema.oneOf)) schema.oneOf.forEach((child, index) => { checkKeywords(child, `${path}.oneOf[${index}]`) })
  if (Array.isArray(schema.anyOf)) schema.anyOf.forEach((child, index) => { checkKeywords(child, `${path}.anyOf[${index}]`) })
  if (Array.isArray(schema.allOf)) schema.allOf.forEach((child, index) => { checkKeywords(child, `${path}.allOf[${index}]`) })
}

/** Resolve a local `$ref` such as `#/$defs/chart` against the root schema. */
function resolveRef(root, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#/')) {
    throw new TypeError(`only local $ref is supported, got ${String(ref)}`)
  }
  let node = root
  for (const segment of ref.slice(2).split('/')) {
    const key = segment.replace(/~1/gu, '/').replace(/~0/gu, '~')
    node = node?.[key]
    if (node === undefined) throw new TypeError(`unresolvable $ref: ${ref}`)
  }
  return node
}

/** The JSON type name of a value, using the schema vocabulary. */
function jsonTypeOf(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
  return typeof value
}

/**
 * Validate one value against a schema.
 * @param {unknown} value - the candidate.
 * @param {object} schema - the schema; may contain `$ref`.
 * @param {object} root - the schema `$ref`s resolve against.
 * @param {string} path - where this value sits, for the message.
 * @returns {string|undefined} the first error, or undefined when valid.
 */
export function validate(value, schema, root = schema, path = '$') {
  if (schema === true) return undefined
  if (schema === false) return `${path}: 値は許可されていません`
  if (schema.$ref !== undefined) return validate(value, resolveRef(root, schema.$ref), root, path)

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    const actual = jsonTypeOf(value)
    const matches = types.some((type) => type === actual
      || (type === 'number' && actual === 'integer'))
    if (!matches) return `${path}: ${types.join(' か ')} が必要ですが ${actual} でした`
  }
  if (schema.const !== undefined && !deepEqual(value, schema.const)) {
    return `${path}: ${JSON.stringify(schema.const)} である必要があります`
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((option) => deepEqual(value, option))) {
    return `${path}: ${schema.enum.map(option => JSON.stringify(option)).join(' / ')} のいずれかである必要があります`
  }
  if (Array.isArray(schema.oneOf)) {
    const errors = []
    let matched = 0
    for (const [index, option] of schema.oneOf.entries()) {
      const error = validate(value, option, root, path)
      if (error === undefined) matched += 1
      else errors.push(`選択肢${index + 1}: ${error}`)
    }
    if (matched === 0) return `${path}: どの形式にも当てはまりません（${errors.join(' / ')}）`
    if (matched > 1) return `${path}: 複数の形式に当てはまります`
  }
  if (Array.isArray(schema.allOf)) {
    for (const option of schema.allOf) {
      const error = validate(value, option, root, path)
      if (error !== undefined) return error
    }
  }
  if (Array.isArray(schema.anyOf)) {
    if (!schema.anyOf.some((option) => validate(value, option, root, path) === undefined)) {
      return `${path}: 許可された形式に当てはまりません`
    }
  }
  if (schema.not !== undefined && validate(value, schema.not, root, path) === undefined) {
    return `${path}: 許可されていない値です`
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) return `${path}: ${schema.minimum} 以上である必要があります`
    if (schema.maximum !== undefined && value > schema.maximum) return `${path}: ${schema.maximum} 以下である必要があります`
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) return `${path}: ${schema.exclusiveMinimum} より大きい必要があります`
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) return `${path}: ${schema.exclusiveMaximum} より小さい必要があります`
    if (schema.multipleOf !== undefined && schema.multipleOf > 0) {
      const ratio = value / schema.multipleOf
      if (Math.abs(ratio - Math.round(ratio)) > 1e-9) return `${path}: ${schema.multipleOf} の倍数である必要があります`
    }
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) return `${path}: ${schema.minLength} 文字以上である必要があります`
    if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${path}: ${schema.maxLength} 文字以下である必要があります`
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) return `${path}: 形式が一致しません（${schema.pattern}）`
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) return `${path}: ${schema.minItems} 件以上である必要があります`
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path}: ${schema.maxItems} 件以下である必要があります`
    if (schema.uniqueItems === true) {
      const seen = new Set()
      for (const item of value) {
        const key = JSON.stringify(item)
        if (seen.has(key)) return `${path}: 重複した要素があります`
        seen.add(key)
      }
    }
    if (schema.items !== undefined) {
      for (const [index, item] of value.entries()) {
        const error = validate(item, schema.items, root, `${path}[${index}]`)
        if (error !== undefined) return error
      }
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const properties = schema.properties ?? {}
    if (Array.isArray(schema.required)) {
      for (const name of schema.required) {
        if (!Object.hasOwn(value, name)) return `${path}.${name}: 必須です`
      }
    }
    for (const [name, child] of Object.entries(value)) {
      if (Object.hasOwn(properties, name)) {
        const error = validate(child, properties[name], root, `${path}.${name}`)
        if (error !== undefined) return error
        continue
      }
      if (schema.patternProperties !== undefined) {
        let handled = false
        for (const [pattern, childSchema] of Object.entries(schema.patternProperties)) {
          if (new RegExp(pattern, 'u').test(name)) {
            handled = true
            const error = validate(child, childSchema, root, `${path}.${name}`)
            if (error !== undefined) return error
          }
        }
        if (handled) continue
      }
      if (schema.additionalProperties === false) return `${path}.${name}: 未定義の項目です`
      if (schema.additionalProperties !== undefined && schema.additionalProperties !== true) {
        const error = validate(child, schema.additionalProperties, root, `${path}.${name}`)
        if (error !== undefined) return error
      }
    }
  }
  return undefined
}

/** Structural equality for `enum` and `const`, which compare JSON values. */
function deepEqual(left, right) {
  if (left === right) return true
  if (typeof left !== typeof right) return false
  if (typeof left !== 'object' || left === null || right === null) return false
  if (Array.isArray(left) !== Array.isArray(right)) return false
  if (Array.isArray(left)) {
    return left.length === right.length && left.every((item, index) => deepEqual(item, right[index]))
  }
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every((key) => Object.hasOwn(right, key) && deepEqual(left[key], right[key]))
}

/** The expression syntax the engine accepts, as a schema pattern fragment. */
const EXPRESSION_PATTERN = '^[0-9A-Za-z_ ()\\+\\-*/%^.,]+$'

/** The schema every `wsr-report` block must satisfy. */
export const REPORT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://local.dsh/value-ui/report.schema.json',
  title: 'インタラクティブレポート',
  type: 'object',
  additionalProperties: false,
  required: ['title', 'inputs', 'elements'],
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 200 },
    description: { type: 'string', maxLength: 2000 },
    notes: { type: 'string', maxLength: 4000 },
    assumptions: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 1000 } },
    inputs: { type: 'array', minItems: 1, maxItems: 12, items: { $ref: '#/$defs/input' } },
    derived: { type: 'object', additionalProperties: { $ref: '#/$defs/derivedValue' } },
    elements: { type: 'array', minItems: 1, maxItems: 40, items: { $ref: '#/$defs/element' } },
  },
  $defs: {
    input: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'label'],
      properties: {
        id: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*$', maxLength: 64 },
        type: { enum: ['range', 'number', 'select', 'toggle'] },
        label: { type: 'string', minLength: 1, maxLength: 120 },
        description: { type: 'string', maxLength: 400 },
        value: { type: ['number', 'boolean'] },
        min: { type: 'number' },
        max: { type: 'number' },
        step: { type: 'number', exclusiveMinimum: 0 },
        unit: { type: 'string', maxLength: 12 },
        format: { type: 'string', maxLength: 24 },
        currency: { type: 'string', maxLength: 8 },
        options: {
          type: 'array',
          minItems: 2,
          maxItems: 12,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['value', 'label'],
            properties: {
              value: { type: 'number' },
              label: { type: 'string', minLength: 1, maxLength: 80 },
            },
          },
        },
      },
    },
    derivedValue: {
      type: 'object',
      additionalProperties: false,
      required: ['expr'],
      properties: {
        expr: { type: 'string', minLength: 1, maxLength: 400, pattern: EXPRESSION_PATTERN },
        format: { type: 'string', maxLength: 24 },
        unit: { type: 'string', maxLength: 12 },
        currency: { type: 'string', maxLength: 8 },
        description: { type: 'string', maxLength: 400 },
      },
    },
    element: {
      oneOf: [
        { $ref: '#/$defs/kpi' },
        { $ref: '#/$defs/chart' },
        { $ref: '#/$defs/table' },
        { $ref: '#/$defs/diagram' },
        { $ref: '#/$defs/note' },
      ],
    },
    kpi: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'label', 'expr'],
      properties: {
        type: { const: 'kpi' },
        label: { type: 'string', minLength: 1, maxLength: 120 },
        expr: { type: 'string', minLength: 1, maxLength: 400, pattern: EXPRESSION_PATTERN },
        format: { type: 'string', maxLength: 24 },
        unit: { type: 'string', maxLength: 12 },
        currency: { type: 'string', maxLength: 8 },
        emphasis: { enum: ['primary', 'secondary'] },
        comparison: { type: 'string', minLength: 1, maxLength: 400, pattern: EXPRESSION_PATTERN },
        comparisonLabel: { type: 'string', maxLength: 120 },
      },
    },
    chart: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'kind', 'categories', 'series'],
      properties: {
        type: { const: 'chart' },
        kind: { enum: ['line', 'bar', 'area', 'stacked-bar', 'pie'] },
        title: { type: 'string', maxLength: 160 },
        categories: { type: 'array', minItems: 1, maxItems: 24, items: { type: 'string', maxLength: 40 } },
        xLabel: { type: 'string', maxLength: 40 },
        yLabel: { type: 'string', maxLength: 40 },
        unit: { type: 'string', maxLength: 12 },
        currency: { type: 'string', maxLength: 8 },
        format: { type: 'string', maxLength: 24 },
        series: {
          type: 'array',
          minItems: 1,
          maxItems: 6,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'expr'],
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 80 },
              expr: { type: 'string', minLength: 1, maxLength: 400, pattern: EXPRESSION_PATTERN },
            },
          },
        },
      },
    },
    table: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'columns'],
      properties: {
        type: { const: 'table' },
        title: { type: 'string', maxLength: 160 },
        categories: { type: 'array', minItems: 1, maxItems: 24, items: { type: 'string', maxLength: 40 } },
        columns: {
          type: 'array',
          minItems: 1,
          maxItems: 6,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'expr'],
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 80 },
              expr: { type: 'string', minLength: 1, maxLength: 400, pattern: EXPRESSION_PATTERN },
              format: { type: 'string', maxLength: 24 },
              unit: { type: 'string', maxLength: 12 },
              currency: { type: 'string', maxLength: 8 },
            },
          },
        },
      },
    },
    diagram: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'nodes'],
      properties: {
        type: { const: 'diagram' },
        title: { type: 'string', maxLength: 160 },
        direction: { enum: ['horizontal', 'vertical'] },
        nodes: {
          type: 'array',
          minItems: 1,
          maxItems: 12,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'label'],
            properties: {
              id: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*$', maxLength: 64 },
              label: { type: 'string', minLength: 1, maxLength: 80 },
              detail: { type: 'string', maxLength: 200 },
              group: { type: 'string', maxLength: 40 },
            },
          },
        },
        edges: {
          type: 'array',
          maxItems: 24,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['from', 'to'],
            properties: {
              from: { type: 'string', maxLength: 64 },
              to: { type: 'string', maxLength: 64 },
              label: { type: 'string', maxLength: 60 },
            },
          },
        },
      },
    },
    note: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'text'],
      properties: {
        type: { const: 'note' },
        text: { type: 'string', minLength: 1, maxLength: 2000 },
        tone: { enum: ['plain', 'assumption', 'warning'] },
      },
    },
  },
}

/** Compile the schema once, so a typo in it fails at load rather than at use. */
compileSchema(REPORT_SCHEMA)

/** Element types this renderer knows how to draw. */
const ELEMENT_TYPES = new Set(['kpi', 'chart', 'table', 'diagram', 'note'])

/**
 * Validate one `wsr-report` block and read it into its runtime shape.
 *
 * The schema check runs first and produces the message a report author can act
 * on; reading afterwards only does work the schema already permitted.
 * @param {unknown} data - the parsed JSON of the block.
 * @returns {object} the report document.
 */
export function readReportDocument(data) {
  if (data && Object.hasOwn(data, 'template')) return readTemplate(data, validate)
  const error = validate(data, REPORT_SCHEMA)
  if (error !== undefined) {
    throw new DocumentProblem('document/schema', `レポートの形式が正しくありません: ${error}`)
  }
  const inputs = readInputs(data.inputs)
  const derived = readDerived(data.derived)
  const elements = data.elements.map((element, index) => readElement(element, index, inputs))
  return {
    kind: 'report',
    title: data.title,
    description: data.description,
    notes: data.notes,
    assumptions: data.assumptions ?? [],
    inputs,
    derived,
    elements,
  }
}

/** Read one element into the shape its component draws. */
function readElement(element, index, inputs) {
  if (!ELEMENT_TYPES.has(element.type)) {
    throw new DocumentProblem('document/element', `未対応の要素です: ${String(element.type)}`, `elements[${index}]`)
  }
  if (element.type === 'kpi') {
    return {
      kind: 'kpi',
      label: element.label,
      expression: element.expr,
      shape: { format: element.format, unit: element.unit, currency: element.currency },
      emphasis: element.emphasis ?? 'secondary',
      comparison: element.comparison,
      comparisonLabel: element.comparisonLabel,
    }
  }
  if (element.type === 'chart') {
    if (element.kind === 'pie' && element.series.length !== 1) {
      throw new DocumentProblem('chart/pie', `円グラフの series は 1 つにしてください: ${element.title ?? index}`)
    }
    return {
      kind: 'chart',
      chartKind: element.kind,
      title: element.title,
      categories: element.categories,
      xLabel: element.xLabel,
      yLabel: element.yLabel,
      shape: { format: element.format, unit: element.unit, currency: element.currency },
      series: element.series.map(series => ({ name: series.name, expression: series.expr })),
    }
  }
  if (element.type === 'table') {
    return {
      kind: 'table',
      title: element.title,
      // A table without categories is a single summary row of the columns; with
      // them, each row binds `x` to that category's index, so the document's own
      // expressions say whether it counts from 0 or from 1.
      categories: element.categories,
      columns: element.columns.map(column => ({
        name: column.name,
        expression: column.expr,
        shape: { format: column.format ?? element.format, unit: column.unit ?? element.unit, currency: column.currency ?? element.currency },
      })),
    }
  }
  if (element.type === 'diagram') {
    const ids = new Set(element.nodes.map(node => node.id))
    if (ids.size !== element.nodes.length) {
      throw new DocumentProblem('diagram/ids', '構成図のノード id が重複しています')
    }
    for (const edge of element.edges ?? []) {
      // A dangling edge is a document bug: say so instead of drawing a line to
      // nowhere.
      if (!ids.has(edge.from) || !ids.has(edge.to)) {
        throw new DocumentProblem('diagram/edge', `構成図の接続先が見つかりません: ${edge.from} → ${edge.to}`)
      }
    }
    return {
      kind: 'diagram',
      title: element.title,
      direction: element.direction ?? 'horizontal',
      nodes: element.nodes,
      edges: element.edges ?? [],
    }
  }
  return { kind: 'note', text: element.text, tone: element.tone ?? 'plain' }
}

/** Re-exported so a caller can read the same declarations without a second import. */
export { readInputs, readDerived }
