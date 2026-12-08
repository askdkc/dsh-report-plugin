# レポートの読み込み例

この文書は `value-ui` の「自分のレポートを表示」にそのまま貼り付けられます。
`wsr-report` のブロックがレポートになり、それ以外は本文として描かれます。

## 待ち時間の試算

確認の回数と1回あたりの待ち時間を決めると、1日と年間の合計が出ます。

```wsr-report
{
  "title": "確認待ちのコスト",
  "description": "回数と待ち時間を動かすと、その場で計算し直します。",
  "inputs": [
    { "id": "checks", "label": "1日の確認回数", "type": "range", "value": 120, "min": 0, "max": 500, "step": 10, "unit": " 回" },
    { "id": "seconds", "label": "1回の待ち時間", "type": "range", "value": 4, "min": 0, "max": 60, "step": 1, "unit": " 秒" },
    { "id": "days", "label": "年間の稼働日数", "type": "range", "value": 200, "min": 1, "max": 366, "step": 1, "unit": " 日" }
  ],
  "derived": {
    "dailyMinutes": { "expr": "checks * seconds / 60", "format": "number" },
    "yearlyHours": { "expr": "dailyMinutes * days / 60", "format": "number" }
  },
  "elements": [
    { "type": "kpi", "label": "1日の待ち時間", "expr": "dailyMinutes", "unit": " 分", "emphasis": "primary" },
    { "type": "kpi", "label": "年間の待ち時間", "expr": "yearlyHours", "unit": " 時間" },
    {
      "type": "chart",
      "kind": "line",
      "title": "累計の待ち時間",
      "categories": ["1年", "2年", "3年", "4年", "5年"],
      "yLabel": "時間",
      "series": [
        { "name": "累計", "expr": "dailyMinutes * days / 60 * (x + 1)" }
      ]
    },
    {
      "type": "table",
      "title": "確認回数ごとの年間待ち時間",
      "categories": ["60 回", "120 回", "180 回"],
      "columns": [
        { "name": "年間（時間）", "expr": "(60 + x * 60) * seconds / 60 * days / 60" }
      ]
    },
    {
      "type": "diagram",
      "title": "どこで待つか",
      "direction": "horizontal",
      "nodes": [
        { "id": "ask", "label": "確認する" },
        { "id": "wait", "label": "待つ" },
        { "id": "resume", "label": "再開する" }
      ],
      "edges": [
        { "from": "ask", "to": "wait" },
        { "from": "wait", "to": "resume" }
      ]
    },
    { "type": "note", "text": "待ち時間は人が待つ時間で、計算資源の待ちは含みません。" }
  ],
  "assumptions": [
    "1回の待ち時間は期間中変わらない。",
    "稼働日数だけを数え、休日は含めない。"
  ]
}
```

上の数値を動かすと、レポートの中だけが変わります。本文と見出しはそのままです。

## 古いブロック

以前の `wsr-workflow` と `wsr-wait` も同じ画面で描けます。

```wsr-wait
{"checks":120,"seconds":4,"days":200}
```

```wsr-workflow
[{"label":"確認の流れ","steps":["前提を確かめる","数値を入れる","結果を読む"],"highlight":2}]
```
