# インタラクティブレポート（Svelte + ECharts）

Markdown の中の `wsr-report` ブロックを、操作できる文書として描くスタンドアロンのアプリです。
モデルは UI の命令ではなく、値・計算式・要素を JSON で書きます。スライダーを動かしても
モデルは呼ばれず、その場で計算し直します。

DSH のプラグイン（`../client.js`）は `wsr-workflow` と `wsr-wait` を描きます。このアプリは
その隣に置く別の描画面で、新しい `wsr-report` を担当します。古い2つのブロックも同じ画面で
描けるので、以前の書き出しをそのまま開けます。

## 使い方

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # dist/ に静的ファイルを出力
pnpm test       # 文書の検証・式・ストリーム読み取り・デモの数値
pnpm check      # svelte-check（型とマークアップ）
```

画面の「自分のレポートを表示」に、DSH の回答をそのまま貼り付けるか、保存した Markdown を
選びます。`wsr-report` のフェンスがレポートになり、それ以外は本文として描かれます。
`examples/report-demo.md` がそのまま読み込める例です。

`dist/` は静的ファイルなので、そのまま静的ホストに置けます。

## 文書の形

````markdown
```wsr-report
{
  "title": "サーバー運用コストの試算",
  "description": "台数と単価を変えると、その場で計算し直します。",
  "inputs": [
    { "id": "servers", "label": "台数", "type": "range", "value": 5, "min": 1, "max": 40, "step": 1, "unit": " 台" }
  ],
  "derived": {
    "monthly": { "expr": "servers * 15000", "format": "currency" }
  },
  "elements": [
    { "type": "kpi", "label": "月額", "expr": "monthly", "format": "currency", "emphasis": "primary" },
    { "type": "chart", "kind": "line", "categories": ["1年", "2年"], "series": [{ "name": "累計", "expr": "monthly * 12 * (x + 1)" }] },
    { "type": "table", "categories": ["1年", "2年"], "columns": [{ "name": "累計", "expr": "monthly * 12 * (x + 1)" }] },
    { "type": "diagram", "nodes": [{ "id": "app", "label": "アプリ" }] },
    { "type": "note", "text": "税抜で計算しています。" }
  ],
  "assumptions": ["単価は期間中変わらない。"]
}
```
````

| 項目 | 内容 |
| --- | --- |
| `inputs` | `range` / `number` / `select` / `toggle`。どの種類も数値ひとつを式の名前空間に渡す |
| `derived` | 名前 → `{expr, format?, unit?, currency?}`。宣言順は問わない |
| `elements` | `kpi` / `chart` / `table` / `diagram` / `note` / `code` / `story` / `sequence` |
| `expr` | `+ - * / % ^`、括弧、`abs` など限られた関数だけ。JavaScript は実行しない |
| `x` | `chart` の系列と `table` の列で、その位置（0 から）を指す |
| `format` | `number` / `currency` / `percent` / `compact` / `measured` |
| `assumptions` / `notes` | 前提と注記。本文ではなく要素の下にまとめて出る |
| `sources` | 出典名と URL の配列。ブロックの下に表示する |

## テンプレート

調査値・比較・試算の多くは、`template` を指定した短い文書だけで表せる。入力欄や計算式をモデルに書かせず、値とラベルだけを渡す。

```json
{"template":"bar","title":"データ文字1字が表すビット数","unit":" bit","labels":["Base16","Base32","Base64"],"series":[{"name":"ビット数","values":[4,5,6]}],"sources":[{"label":"RFC 4648","url":"https://www.rfc-editor.org/rfc/rfc4648.html"}]}
```

| `template` | 内容 |
| --- | --- |
| `bar` / `line` | `labels` と `series`（`name` と `values`）。欠測値は `null`、0 はそのまま保持する |
| `story` | `labels` と 2〜16 の `steps`（`label`、`detail`、`values`、任意の `symbols`）。読んでいる位置に合わせて図を切り替える |
| `scale` | `quantityLabel`・`quantity`・`maxQuantity`・`rateLabel`・`rate`・`resultLabel` から数量 × 単価を試算する |
| `code` | `language` と `code`。ローカルで構文を色分けする |
| `sequence` | 2〜32 の `steps`（`label`、`detail`）。前後移動と再生ができる |

テンプレートは `src/lib/templates.js` で検証し、通常の文書と同じ要素モデルに変換してから描く。

文書は JSON Schema で検証してから描きます。未知の項目、範囲外の値、壊れた式、閉じない
円グラフの系列などは、その要素だけが理由付きで表示され、残りは描かれます。

## 決めていること

- **数値はローカルで計算する。** 式は制限付きの評価器が読み、DOM にもネットワークにも届きません。
- **1つの名前空間。** 入力と派生値は同じ場所に住むので、式はどちらも区別しません。
- **失敗は要素ごと。** 壊れた1つが全体を白紙にしません。
- **ストリームに耐える。** 閉じていないフェンスは「まだ来ている途中」として扱い、検証できた
  ところまでを先に描きます。
- **古いブロックを壊さない。** `wsr-workflow` と `wsr-wait` は専用のコンポーネントで描きます。
- **表の列は式だけ。** 行の位置は `x` が示すので、`1年目` を 1 年目として計算するかは
  文書の式が決めます（読者が暗黙の補正をしない）。

## 構成

| パス | 役割 |
| --- | --- |
| `src/lib/parser.js` | Markdown を本文とフェンスに分ける |
| `src/lib/message.js` | フェンスを検証済みブロックに変える（ストリーム対応） |
| `src/lib/schema.js` | JSON Schema の検証と文書の読み取り |
| `src/lib/expression.js` | 制限付きの式評価器 |
| `src/lib/model.js` | 入力・派生値・要素の計算 |
| `src/components/ReportView.svelte` | 操作と再計算の中心 |
| `src/components/ChartView.svelte` | ECharts の描画 |

## ライセンス

[MIT License](../LICENSE) © 2026 dkc
