---
name: dsh-report-visuals
description: Produce DSH report blocks for workflow diagrams, charts, interactive estimates and data tables.
---
For a process comparison, emit a fenced wsr-workflow JSON array of rows with label and steps. For repeated waiting, wsr-wait takes checks per day (0–500), seconds per check (0–60), and working days (0–366), all integers.

For a custom visual, use a fenced wsr-report JSON object in the answer. Include title, inputs (an empty array for a static report) and elements. Give each input a unique id. Expressions refer to those ids, derived values and the zero-based category index x. Use the user's data or clearly mark hypothetical inputs. Keep citations in adjacent prose.

Example of a hypothetical monthly cost, in the same currency as the daily rate:

```wsr-report
{"title":"Monthly cost estimate","inputs":[{"id":"days","label":"Days","type":"range","min":1,"max":31,"step":1,"value":20}],"derived":{"monthly":{"expr":"days * 15"}},"elements":[{"type":"kpi","label":"Monthly cost","expr":"monthly"},{"type":"chart","kind":"bar","title":"Cost over time","categories":["One month","Two months"],"series":[{"name":"Cost","expr":"monthly * (x + 1)"}]}],"assumptions":["The illustrative daily rate is 15."]}
```

For a table, use categories for row labels and columns with name and expr. For a diagram, use nodes with id and label and edges with from and to. A note element takes text. Choose only elements that answer the question. Supply valid JSON without comments or trailing commas, close each fence, and keep model-written JavaScript and HTML out of the payload.
