# DSH ウェブ活動レポート

DSHでウェブ調査の質問・回答・出典をまとめて読めるプラグインです。レポートはHTMLやMarkdownで書き出せます。PDFは印刷画面から保存できます。

## インストール

DSHのWeb版で使っているプロファイルに追加します。以下はプロファイル名が `web` の場合です。

```sh
git clone https://github.com/askdkc/dsh-report-plugin.git
dsh plugin --profile web add ./dsh-report-plugin
```

DSHを再起動し、ウェブ調査をしたセッションで、画面上部の虫眼鏡アイコンから「ウェブ活動レポート」を開きます。

## 操作できるレポート

[動作確認の待ち時間を試算するレポート](examples/feedback-loop.html)をダウンロードしてブラウザで開くと、スライダーで回数と秒数を変えられます。[元のMarkdown](examples/feedback-loop.md)には、工程図と計算欄の記述例があります。

DSHで調査を依頼するときは、この記述例を渡し、回答本文に同じ形式のコードブロックを含めるよう指定してください。サイドバー、拡大表示、書き出したHTMLで操作できます。Markdownにはブロックの定義が残ります。

- `wsr-workflow` には工程ごとの見出し（`label`）と手順の配列（`steps`）を持つ行をJSON配列で指定します。`highlight` に手順の番号（1から）を指定すると、その手順に枠が付きます。
- `wsr-wait` には1日の確認回数（`checks`、0〜500）、1回の待ち時間（`seconds`、0〜60秒）、年間稼働日数（`days`、0〜366）を整数で指定します。

## 宣言的なレポート `wsr-report`

`wsr-report` は、値・計算式・要素をJSONで書く新しいブロックです。`wsr-workflow` と `wsr-wait` はこれまでどおり動くので、既存の回答は書き換えなくてかまいません。

`wsr-report` は [Svelte + ECharts のアプリ](value-ui/README.md)が描きます。プラグインはこの2つの旧ブロックを担当し、新しいブロックは隣のアプリが担当します。

```sh
cd value-ui
pnpm install
pnpm dev
```

開いた画面の「自分のレポートを表示」に回答を貼り付けると、`wsr-report` がスライダー・KPI・グラフ・表・構成図になります。そのまま読める例は [examples/report.md](examples/report.md) です。`dist/` は静的ファイルなので、そのまま置けます。

```markdown
```wsr-report
{
  "title": "サーバー運用コストの試算",
  "inputs": [
    { "id": "servers", "label": "台数", "type": "range", "value": 5, "min": 1, "max": 40, "step": 1, "unit": " 台" }
  ],
  "derived": { "monthly": { "expr": "servers * 15000", "format": "currency" } },
  "elements": [
    { "type": "kpi", "label": "月額", "expr": "monthly", "format": "currency", "emphasis": "primary" }
  ]
}
```
```

要素は `kpi` / `chart` / `table` / `diagram` / `note` の5種類です。式は `+ - * / % ^` と限られた関数だけで、JavaScriptは実行しません。詳しい形と決めごとは [value-ui/README.md](value-ui/README.md) にまとめています。

## ライセンス

[MIT License](LICENSE) © 2026 dkc
