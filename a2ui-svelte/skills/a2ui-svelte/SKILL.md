---
name: a2ui-svelte
description: Show an interactive interface inside a DSH chat reply with an `a2ui` fenced block (A2UI v1.0 basic catalog rendered by the locally maintained Svelte renderer). Use when the user asks for a form, card, calculator, choice picker, or other structured/interactive output in chat, or when asked about A2UI in DSH.
---

# A2UI in chat (`a2ui` fence)

The `@local/a2ui-svelte` plugin renders an `a2ui` Markdown code block in the reply as an interactive Svelte surface. Write **A2UI v1.0 messages as JSON**. The renderer is local (Svelte 5, basic catalog); no external service is called when a block renders.

- Put the whole payload in one ` ```a2ui ` fence. Use JSON only — no comments, no trailing commas.
- The payload is one message object, an array of message objects, or `{"messages":[…]}`. Every message may carry `"version": "1.0"`.
- Simplest shape: one `createSurface` carrying `surfaceId`, `catalogId`, inline `components` and the initial `dataModel`:

```a2ui
{
  "version": "1.0",
  "createSurface": {
    "surfaceId": "main",
    "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
    "components": [
      { "id": "root", "component": "Column", "children": ["title", "name", "go"] },
      { "id": "title", "component": "Text", "variant": "body",
        "text": { "@call": "formatString", "args": { "value": "Hello, ${/name}!" } } },
      { "id": "name", "component": "TextField", "label": "Your name", "value": { "@path": "/name" } },
      { "id": "go_label", "component": "Text", "text": "Send" },
      { "id": "go", "component": "Button", "variant": "primary", "child": "go_label",
        "action": { "event": { "name": "hello", "context": { "name": { "@path": "/name" } } } },
        "@checks": [ { "condition": { "@call": "required", "args": { "value": { "@path": "/name" } } }, "message": "Enter your name" } ] }
    ],
    "dataModel": { "name": "world" }
  }
}
```

- While the reply is still streaming, the block shows as code; once the message settles it renders. A later message can update an existing surface with `updateComponents`, `updateDataModel` and `deleteSurface` in the same fence.
- **The fence renders only when it is the exact language `a2ui`.** Surround it with prose for the reader; do not put the fence inside another code block.

## Components (type name → props)

Structural props: every component has `id` (UAX #31 identifier), `component`, optional `weight` (flex grow in Row/Column), `@accessibility` `{label, description, live, hidden}`, and `@checks`.

| component | props |
| --- | --- |
| `Text` | `text`, `variant` `body`/`caption`; simple inline Markdown `**bold**`, `*italic*`, `` `code` ``, line breaks |
| `Image` | `url`, `description` (alt), `fit` `contain`/`cover`/`fill`/`none`/`scaleDown`, `variant` `icon`/`avatar`/`smallFeature`/`mediumFeature`/`largeFeature`/`header` |
| `Icon` | `name` (catalog icon name or `{ "svgPath": "M…" }`) |
| `Video` | `url`, `posterUrl` |
| `AudioPlayer` | `url`, `description` |
| `Row` | `children`, `justify` `start`/`center`/`end`/`spaceBetween`/`spaceAround`/`spaceEvenly`/`stretch`, `align` `start`/`center`/`end`/`stretch` |
| `Column` | `children`, `justify` (`start`/`center`/`end`/`spaceBetween`/`spaceAround`/`spaceEvenly`/`stretch`), `align` (`start`/`center`/`end`/`stretch`) |
| `List` | `children`, `direction` `vertical`/`horizontal`, `align` |
| `Card` | `child` |
| `Tabs` | `tabs`: `[{ "title": DynamicString, "child": "componentId" }]` |
| `Modal` | `trigger` (component id; its button opens the dialog instead of running its own action), `content` |
| `Divider` | `axis` `horizontal`/`vertical` |
| `Button` | `child` (label component id), `variant` `default`/`primary`/`borderless`, `action` |
| `TextField` | `label`, `value`, `placeholder`, `variant` `shortText`/`longText`/`number`/`obscured` |
| `CheckBox` | `label`, `value` (boolean) |
| `ChoicePicker` | `label`, `options` `[{label, value}]`, `value` (array of selected value strings), `variant` `mutuallyExclusive`/`multipleSelection`, `displayStyle` `checkbox`/`chips`, `filterable` |
| `Slider` | `value`, `min` (default 0), `max`, `steps` (number of divisions), `label` |
| `DateTimeInput` | `value` (ISO 8601 string), `enableDate`, `enableTime`, `min`, `max`, `label` |

`children` / `child` hold **component ids**, not inline objects. `children` is either an array of ids (`"children": ["a", "b"]`) or a template:

```json
{ "id": "list", "component": "Column", "children": { "path": "/items", "componentId": "row_template" } }
```

The template component renders once per array item; inside it, relative paths (`"name"`) resolve to the item, absolute paths (`"/company"`) to the root, and `@index` is the 0-based position.

## Dynamic values: bindings and functions

Any `DynamicString` / `DynamicNumber` / `DynamicBoolean` / `DynamicStringList` / `DynamicValue` may be a literal or:

- `{ "@path": "/user/name" }` — data binding (JSON Pointer). In a template a path without a leading `/` is relative to the item scope.
- `{ "@call": "formatString", "args": { "value": "Hi ${/name}!" } }` — function call. Inside `formatString`, `${/path}` interpolates, `${formatDate(value:${/date}, format:'yyyy-MM-dd')}` nests a call inside `${…}`. Escape a literal as `\${`.
- Plain objects/arrays are literal and may contain nested bindings.

Functions available: `required`, `regex`, `length`, `numeric`, `email`, `formatString`, `formatNumber(value, decimals?, grouping?)`, `formatCurrency(value, currency, decimals?, grouping?)`, `formatDate(value, format)` (TR35 tokens `yyyy yy MMMM MMM MM M EEEE EEE E dd d HH H hh h mm m ss s a`, or `ISO`), `pluralize(value, other, zero?, one?, two?,… )`, `openUrl(url)` (user gesture only), `and(values)`, `or(values)`, `not(value)`, and the system function `@index(offset?)`.

Inputs (`TextField`, `CheckBox`, `Slider`, `ChoicePicker`, `DateTimeInput`) write two-way to the bound `@path` in the surface data model; other components reading the same path update immediately. Inputs are local until an action is sent.

## Checks and actions

- `@checks` is an array of `{ "condition": FunctionCall | DataBinding, "message": "…" }`; a failing rule with severity `error` disables a `Button` and shows its message under an input. Use `and`/`or` to combine validation functions. Example: `{ "condition": { "@call": "and", "args": { "values": [ { "@call": "required", "args": { "value": { "@path": "/email" } } }, { "@call": "email", "args": { "value": { "@path": "/email" } } } ] } }, "message": "Enter a valid email" }`.
- `action.event`: `{ "name": "submit", "userMessage": "Optional text for the chat message", "context": { "email": { "@path": "/email" } } }`. Clicking the button sends those resolved values into the chat as a user message; the agent then replies or emits a fresh `a2ui` block. That new block starts from its own `dataModel`, so include all state it needs. Buttons are disabled while a send is in flight.
- `action.functionCall`: run locally, e.g. `{ "@call": "openUrl", "args": { "url": { "@path": "/url" } } }` (http/https only).

## Limits of the local renderer

- **v1.0 basic catalog only**; other components are skipped. `callRendererFunction` / `agentFunctionResponse` and custom catalogs/functions are not supported.
- Inline Markdown is limited to bold, italic, inline code, and line breaks; HTML, images and links are not interpreted.
- Named icons: common names are drawn; a name without artwork shows a generic mark. `{ "svgPath": "…" }` always works (SVG path data only).
- If JSON is invalid, the reply shows the problem and the raw block instead of an interface. Check the JSON carefully before sending.
