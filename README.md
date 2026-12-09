# DSH ウェブ活動レポート

DSHでウェブ調査の質問・回答・出典をまとめて読めるプラグインです。レポートはHTMLやMarkdownで書き出せます。PDFは印刷画面から保存できます。

## インストール

DSHのWeb版で使っているプロファイルに追加します。以下はプロファイル名が `web` の場合です。

```sh
git clone https://github.com/askdkc/dsh-report-plugin.git
dsh plugin --profile web add ./dsh-report-plugin
```

DSHを再起動すると、プラグインが回答の構成を扱う `dsh-report-writing` と、図表の記述方法を扱う `dsh-report-visuals` を登録します。対応する図表はチャットの回答内に表示されます。画面上部の虫眼鏡からレポートを開くと、拡大表示や書き出しができます。

## 操作できるレポート

[動作確認の待ち時間を試算するレポート](examples/feedback-loop.html)をダウンロードしてブラウザで開くと、スライダーで回数と秒数を変えられます。[元のMarkdown](examples/feedback-loop.md)には、工程図と計算欄の記述例があります。

プラグインを読み込むと、DSHは調査結果や比較、試算を伝えるのに適した場面で、回答をレポートにまとめます。質問が単純なら短く答え、回答形式の指定があればそれを優先します。工程の比較や待ち時間の試算では、必要に応じて以下のブロックを使います。サイドバー、拡大表示、書き出したHTMLで操作でき、Markdownにはブロックの定義が残ります。

- `wsr-workflow` には工程ごとの見出し（`label`）と手順の配列（`steps`）を持つ行をJSON配列で指定します。`highlight` に手順の番号（1から）を指定すると、その手順に枠が付きます。
- `wsr-wait` には1日の確認回数（`checks`、0〜500）、1回の待ち時間（`seconds`、0〜60秒）、年間稼働日数（`days`、0〜366）を整数で指定します。

## 宣言的なレポート `wsr-report`

`wsr-report` は、値・計算式・要素をJSONで書く新しいブロックです。`wsr-workflow` と `wsr-wait` はこれまでどおり動くので、既存の回答は書き換えなくてかまいません。

チャット、サイドバー、書き出したHTMLは同じ [Svelte + ECharts のレンダラー](value-ui/README.md) を使います。スライダーを動かすと数値とグラフが再計算されます。PDFでは質問のトピックが表題になり、図表は印刷時の表示で保存されます。[レポートの記述例](examples/report.md)も参照できます。

クライアントを変更した場合は `cd value-ui && pnpm install && node build-client.mjs` で配布用の `report-client.js` を更新してください。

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
