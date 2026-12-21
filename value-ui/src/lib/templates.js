// Template payloads contain observations and labels. Layout, chart options,
// calculations and playback are owned by the renderer.
import { DocumentProblem, readInputs } from './model.js'

const label = { type: 'string', minLength: 1, maxLength: 240 }
const finite = { type: 'number', minimum: -Number.MAX_VALUE, maximum: Number.MAX_VALUE }
const count = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER }
const list = (items, maxItems) => ({ type: 'array', items, minItems: 1, maxItems })
const record = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false })
const series = record({ name: label, values: list({ ...finite, type: ['number', 'null'] }, 240) })
const chartFields = { labels: list(label, 240), series: list(series, 12) }
const fields = {
  story: {
    labels: { ...list(label, 6), uniqueItems: true },
    steps: { ...list(record({ label, detail: { type: 'string', minLength: 1, maxLength: 2000 },
      values: list({ ...finite, minimum: 0 }, 6), symbols: list({ type: 'string', maxLength: 48 }, 6) }, ['label', 'detail', 'values']), 16), minItems: 2 },
  },
  bar: chartFields,
  line: chartFields,
  scale: { quantityLabel: label, rateLabel: label, resultLabel: label, quantity: count, maxQuantity: { ...count, minimum: 1 }, rate: finite },
  code: { language: label, code: { type: 'string', minLength: 1, maxLength: 32000 } },
  sequence: { steps: { ...list(record({ label, detail: { type: 'string', maxLength: 2000 } }), 32), minItems: 2 } },
}
const common = {
  title: label, description: { type: 'string', maxLength: 2000 },
  sources: list(record({ label, url: { type: 'string', maxLength: 2048 } }), 20),
}

/** Read a named template into the same view model as a custom report. */
export function readTemplate(data, validate) {
  if (typeof data.template !== 'string' || !Object.hasOwn(fields, data.template)) throw new DocumentProblem('template/name', 'Unknown report template')
  const spec = fields[data.template]
  const properties = { ...common, template: { const: data.template }, ...spec }
  if (['bar', 'line', 'scale', 'story'].includes(data.template)) properties.unit = label
  const problem = validate(data, record(properties, ['title', 'template', ...Object.keys(spec)]))
  if (problem) throw new DocumentProblem('template/data', problem)
  for (const { url } of data.sources ?? []) {
    if (!URL.canParse(url) || !['http:', 'https:'].includes(new URL(url).protocol)) {
      throw new DocumentProblem('template/source', 'Source links must be absolute HTTP(S) URLs')
    }
  }
  const report = { kind: 'report', title: data.title, description: data.description, sources: data.sources ?? [],
    assumptions: [], derived: new Map(), inputs: [], elements: [] }
  const shape = { format: 'measured', unit: data.unit }
  if (data.template === 'bar' || data.template === 'line') {
    if (data.series.some(entry => entry.values.length !== data.labels.length)
      || new Set(data.series.map(entry => entry.name)).size !== data.series.length) {
      throw new DocumentProblem('template/series', 'Use a distinct series name and one value per label; use null for missing observations')
    }
    report.elements.push({ kind: 'chart', chartKind: data.template, categories: data.labels, series: data.series, yLabel: data.unit, shape })
  } else if (data.template === 'story') {
    if (data.steps.some(step => step.values.length !== data.labels.length)) {
      throw new DocumentProblem('template/story', 'Every scene needs one nonnegative value per label')
    }
    const maximum = Math.max(...data.steps.flatMap(step => step.values))
    for (const step of data.steps) {
      if (step.symbols && (maximum > 24 || step.symbols.length !== data.labels.length
        || step.symbols.some((text, i) => [...text].length !== step.values[i]))) {
        throw new DocumentProblem('template/symbols', 'Each symbol strip must match its count; use up to 24 symbols per series')
      }
    }
    report.elements.push({ kind: 'story', labels: data.labels, steps: data.steps, unit: data.unit,
      maximum })
  } else if (data.template === 'scale') {
    if (data.quantity > data.maxQuantity) throw new DocumentProblem('template/quantity', 'quantity exceeds maxQuantity')
    report.inputs = readInputs([
      { id: 'quantity', type: 'range', label: data.quantityLabel, value: data.quantity, min: 0, max: data.maxQuantity, step: 1 },
      { id: 'rate', type: 'number', label: data.rateLabel, value: data.rate, format: 'measured' },
    ])
    report.elements.push({ kind: 'kpi', label: data.resultLabel, expression: 'quantity * rate', emphasis: 'primary', shape })
  } else if (data.template === 'code') {
    report.elements.push({ kind: 'code', language: data.language, code: data.code })
  } else {
    report.elements.push({ kind: 'sequence', steps: data.steps })
  }
  return report
}
