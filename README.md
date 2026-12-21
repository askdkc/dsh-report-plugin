# DSH ウェブ活動レポート

DSHでウェブ調査の質問・回答・出典をまとめて読めるプラグインです。レポートはHTMLやMarkdownで書き出せます。PDFは印刷画面から保存できます。

## インストール

DSHのWeb版で使っているプロファイルに追加します。以下はプロファイル名が `web` の場合です。

```sh
git clone https://github.com/askdkc/dsh-report-plugin.git
dsh plugin --profile web add ./dsh-report-plugin
```

DSHを再起動すると、プラグインが回答の構成を扱う `dsh-report-writing`、図表の記述方法を扱う `dsh-report-visuals`、調査の進め方を扱う `dsh-research-workflow` を登録します。対応する図表はチャットの回答内に表示されます。画面上部の虫眼鏡からレポートを開くと、拡大表示や書き出しができます。

DSH 0.3.0-rc.4 に対応しています。対応バージョンは `engines.dsh`（`^0.2.3-alpha.3 || ^0.3.0-rc.4`）に記載しています。

## 操作できるレポート

[動作確認の待ち時間を試算するレポート](examples/feedback-loop.html)をダウンロードしてブラウザで開くと、スライダーで回数と秒数を変えられます。[元のMarkdown](examples/feedback-loop.md)には、工程図と計算欄の記述例があります。

プラグインを読み込むと、DSHは調査結果や比較、試算を伝えるのに適した場面で、回答をレポートにまとめます。質問が単純なら短く答え、回答形式の指定があればそれを優先します。工程の比較や待ち時間の試算では、必要に応じて以下のブロックを使います。サイドバー、拡大表示、書き出したHTMLで操作でき、Markdownにはブロックの定義が残ります。

- `wsr-workflow` には工程ごとの見出し（`label`）と手順の配列（`steps`）を持つ行をJSON配列で指定します。`highlight` に手順の番号（1から）を指定すると、その手順に枠が付きます。
- `wsr-wait` には1日の確認回数（`checks`、0〜500）、1回の待ち時間（`seconds`、0〜60秒）、年間稼働日数（`days`、0〜366）を整数で指定します。

## 調査値を入れて使うテンプレート

回答は結論から始め、必要な箇所に `wsr-report` ブロックを置きます。モデルは `template` と値を選び、プラグインが図表や操作部を描画します。[実例：Base16 と Base64 の比較](examples/base-encoding.md) では、規格の値・計算結果・試算の仮定を分けています。

| テンプレート | 表示 |
|---|---|
| `bar` / `line` | 分類別の棒グラフ／順序のある折れ線グラフ。複数系列と数値表に対応し、欠測値は `null` で指定できます。 |
| `story` | 読んでいる段落に連動して棒グラフを切り替えます。すべての場面で目盛りを固定し、狭い画面や動きを抑える設定では場面を手動で選べます。[Base64 の作例](examples/encoding-story.md) |
| `scale` | 数量と単価・倍率を変えると積を再計算します。 |
| `code` | コードと出典をまとめて表示します。JavaScript、TypeScript、Python、Go、PHP、SQL、Bash、CSS、HTML/XML、JSON の構文を色分けします。 |
| `sequence` | 手順を順に再生できます。一時停止・前後移動ができ、印刷では全手順を表示します。 |

各テンプレートには `description` と `sources`（出典名と URL）を添えられます。DSH が読み込む[テンプレートの書式](skills/dsh-report-visuals/SKILL.md)に入力欄と記述例があります。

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

段落と図の連動には [The Pudding の Svelte Starter](https://github.com/the-pudding/svelte-starter/tree/403ce15081697be417815b4e71140e9cf83c0eff/src/components) の `Scrolly.svelte` とスクロール／静的表示のデモを DSH 向けに移植しています。[MIT ライセンス](licenses/pudding-svelte-starter.txt)

## ローカル Firecrawl で検索・取得する

ローカルで動く [Firecrawl](https://github.com/firecrawl/firecrawl) に接続し、モデルが次のツールを使えるようにします。

| ツール | 動作 |
|---|---|
| `firecrawl_search` | 検索語（`query`）を `/v1/search` に渡し、URL・タイトル・短い抜粋を返します。件数は `limit`（1〜10、既定5）で指定できます。 |
| `firecrawl_scrape` | URL を `/v1/scrape` に渡し、本文を Markdown で返します。長いページは4万文字で打ち切ります。 |

どちらの呼び出しも、通常のウェブ調査と同じくレポートの検索・取得エントリに残り、出典として参照できます。DSH 標準の `web_search` / `web_fetch` は置き換えません。

接続先は既定で `http://localhost:3002` です。変えるときは環境変数 `FIRECRAWL_API_URL` か、プラグイン設定の `firecrawl.baseURL` を指定します。認証が必要な場合は `FIRECRAWL_API_KEY`（または `firecrawl.apiKey`）を設定すると `Authorization: Bearer` を送ります。通信のタイムアウトは既定で60秒で、`firecrawl.timeoutMs` で変更できます。

対応する操作は検索と1ページの取得です。クロールやサイトマップの取得は含みません。

プラグイン設定の例（プロファイルの `cordis.patch.yml`）:

```yaml
- id: web-search-report
  name: '@local/web-search-report'
  config:
    firecrawl:
      baseURL: http://localhost:3002
```

## 調査を頼まれたときの手順

調査・リサーチ・事実確認・比較検証を頼まれると、DSHは `dsh-research-workflow` を読み込み、その手順で進めます。依頼の目的と論点を分解することから始め、提供されたURLの原文確認、Firecrawlなどによる情報収集、一次資料の精読、根拠の整理、反証と例外の調査、出典と数値の再検証を経て報告します。取得に失敗したときは別の手段を試し、確認できた範囲と未確認事項を分けて示します。

手順書は[スキル本文](skills/dsh-research-workflow/SKILL.md)にあります。Firecrawlの利用可能な機能は環境ごとに確認し、このプラグインの `firecrawl_search` / `firecrawl_scrape` が使えない場合は `web_search` / `web_fetch` やブラウザなど別の取得手段に切り替えます。

## ライセンス

[MIT License](LICENSE) © 2026 dkc
