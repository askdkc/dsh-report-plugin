---
name: dsh-report-visuals
description: Produce DSH report blocks for workflow diagrams, charts, interactive estimates and data tables.
---
Choose a built-in template first. Place the finding in prose, then output a fenced `wsr-report` with the template name, title and data. The plugin supplies layout, HTML, calculations, controls, highlighting and playback. For researched values, include the unit, scope/date in description when relevant, and sources as an array of {"label":"…","url":"https://…"} for each block. Use only sources actually consulted. Identify calculated or hypothetical values. Use null for missing chart observations; preserve observed zeros.

| template | Fields after title | Use |
|---|---|---|
| bar | labels, series, optional unit | Compare categories; series is an array of {name, values}, one value per label. |
| story | labels, steps, optional unit | Explain how comparable quantities change across 2–16 scenes. Each scene has label, detail and values in label order. Use 1–6 distinct labels, nonnegative values and one common unit. For counts of up to 24 characters, optionally give each step a symbols array with one exact string per label; each character occupies one cell. Explain what changes in each scene. The renderer fixes the scale, synchronizes the chart to reading position, and supplies a manual view and printable table. |
| line | same fields as bar | Show ordered changes. Supply equally spaced observations or make the categorical spacing explicit. |
| scale | quantityLabel, quantity, maxQuantity, rateLabel, rate, resultLabel, optional unit | Estimate quantity × rate. Quantity is an integer from 0 to maxQuantity; readers can change both inputs. |
| code | language, code | Show literal source with syntax highlighting and an adjacent citation. Use an ordinary language fence for short inline examples. |
| sequence | steps | Show a change or process over time; each step has a label and detail. The reader controls playback. |

For example, a comparison from the RFC 4648 encodings uses this complete payload:

```wsr-report
{"template":"bar","title":"Bits per data character","unit":" bits","labels":["Base16","Base32","Base64"],"series":[{"name":"Bits","values":[4,5,6]}],"sources":[{"label":"RFC 4648 §§4, 6, 8","url":"https://www.rfc-editor.org/rfc/rfc4648.html"}]}
```

For a process comparison, emit a fenced wsr-workflow JSON array of rows with label and steps. For repeated waiting, wsr-wait takes checks per day (0–500), seconds per check (0–60), and working days (0–366), all integers.

Only when the fixed templates cannot express the question, use a fenced wsr-report JSON object in the answer. Include title, inputs (at least one input for this custom format) and elements. Give each input a unique id. Expressions refer to those ids, derived values and the zero-based category index x. Use the user's data or clearly mark hypothetical inputs. Keep citations in adjacent prose.

Example of a hypothetical monthly cost, in the same currency as the daily rate:

```wsr-report
{"title":"Monthly cost estimate","inputs":[{"id":"days","label":"Days","type":"range","min":1,"max":31,"step":1,"value":20}],"derived":{"monthly":{"expr":"days * 15"}},"elements":[{"type":"kpi","label":"Monthly cost","expr":"monthly"},{"type":"chart","kind":"bar","title":"Cost over time","categories":["One month","Two months"],"series":[{"name":"Cost","expr":"monthly * (x + 1)"}]}],"assumptions":["The illustrative daily rate is 15."]}
```

For a table, use categories for row labels and columns with name and expr. For a diagram, use nodes with id and label and edges with from and to. A note element takes text. Choose only elements that answer the question. Supply valid JSON without comments or trailing commas, close each fence, and keep model-written JavaScript and HTML out of the payload.
