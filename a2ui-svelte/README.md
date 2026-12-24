# A2UI Svelte surface（`@local/a2ui-svelte`）

A2UI v1.0 の基本カタログを Svelte 5 で描くレンダラーと、DSH のチャット出力に組み込むクライアントプラグインです。回答中の `a2ui` コードブロックが、カード・テキスト・入力欄・タブ・モーダルなどの操作できる UI になります。

- エージェント側の指示は [skills/a2ui-svelte/SKILL.md](skills/a2ui-svelte/SKILL.md) にあります（プラグインを有効にするとスキルとして読み込まれます）。
- プロトコルは [a2ui-project/a2ui](https://github.com/a2ui-project/a2ui) の `specification/v1_0` と `catalogs/basic/v1/catalog.json` を参照しました。コミュニティ製レンダラー（`svelte-a2ui` など）やその他の A2UI 実装パッケージは使っていません。このリポジトリ内の `renderer/` がレンダラー本体です。

## 使い方

回答に `a2ui` のフェンスを書き、中に A2UI v1.0 のメッセージ（JSON）を置きます。

````markdown
```a2ui
{
  "version": "1.0",
  "createSurface": {
    "surfaceId": "main",
    "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
    "components": [
      { "id": "root", "component": "Column", "children": ["title", "name", "submit"] },
      { "id": "title", "component": "Text", "text": { "@call": "formatString", "args": { "value": "こんにちは、${/name} さん" } } },
      { "id": "name", "component": "TextField", "label": "名前", "value": { "@path": "/name" } },
      { "id": "submit_label", "component": "Text", "text": "送信" },
      { "id": "submit", "component": "Button", "variant": "primary", "child": "submit_label",
        "action": { "event": { "name": "hello", "context": { "name": { "@path": "/name" } } } } }
    ],
    "dataModel": { "name": "世界" }
  }
}
```
````

- ストリーミング中は通常のコードブロックのまま表示し、回答が確定するとサーフェスに切り替わります。
- 1 つのフェンスには 1 メッセージ、メッセージの配列、`{"messages":[…]}` のいずれかを書けます。`createSurface` に `components` と `dataModel` を同梱する形が最短です。
- 入力欄の変更はそのフェンス内のデータモデルにだけ反映されます（エージェントへは送られません）。`Button` の `action.event` を押すと、`name` と解決済みの `context` が「A2UI action from the a2ui block above: …」というユーザーメッセージとして現在のセッションに送られ、エージェントが返答または新しい `a2ui` ブロックを返します。送信中はボタンを無効にして重複送信を防ぎます。
- `action.functionCall` はローカルで実行します（例: `openUrl` は http/https のみ）。

## 対応範囲

- **プロトコル**: v1.0 の `createSurface` / `updateComponents` / `updateDataModel` / `deleteSurface`。JSON Pointer の絶対・相対スコープ、テンプレート（`children: { path, componentId }`）、`@index`、データバインディング、関数呼び出し、`formatString` のネスト、`@checks` の検証、`@accessibility`（label / description / live / hidden）と `weight`。
- **基本カタログの 18 コンポーネント**: `Text` `Image` `Icon` `Video` `AudioPlayer` `Row` `Column` `List` `Card` `Tabs` `Modal` `Divider` `Button` `TextField` `CheckBox` `ChoicePicker` `Slider` `DateTimeInput`。
- **基本カタログの関数**: `required` `regex` `length` `numeric` `email` `formatString` `formatNumber` `formatCurrency` `formatDate` `pluralize` `openUrl` `and` `or` `not`、および `@index`。
- **外観**: Shadow DOM に閉じ込め、DSH のテーマトークン（`--dsw-alias-*`）を継承します。トークンがない単体利用時はフォールバック色で表示します。

## できないこと・制限

- `callRendererFunction` / `agentFunctionResponse`、カスタムカタログ・カスタム関数は対象外です。
- `Text` の Markdown はインラインの `**太字**`・`*斜体*`・`` `コード` ``・改行だけです。HTML や画像、リンクは解釈しません。
- `Icon` の名前付きセットは一般的な約 30 種類のみ描画し、それ以外は汎用の印にフォールバックします。`{ "svgPath": "…" }` は常に使えます。
- サーフェスの状態はそのフェンス（要素）の中だけにあります。新しい `a2ui` ブロックを出したときは新しいサーフェスになるので、必要なデータを含め直してください。
- エージェントへのアクション送信は通常のユーザーメッセージとしてキューの最後に追加されます（ターンを中断しません）。
- JSON が壊れている場合は、エラー内容と元のブロックを表示します。

## 開発

```sh
pnpm install
pnpm test      # node:test — プロトコル・式・関数・クライアント登録・要素の失敗表示
pnpm build     # dist/client.js（Svelte レンダラー IIFE + CSS + DSH プラグイン）を生成
pnpm check     # svelte-check
```

| パス | 内容 |
| --- | --- |
| `renderer/src/protocol.js` | メッセージの還元（状態は不変更新） |
| `renderer/src/pointer.js` | JSON Pointer とスコープ解決 |
| `renderer/src/evaluate.js` | バインディング・関数呼び出し・`formatString`・`@checks` |
| `renderer/src/functions.js` | 基本カタログ関数と値の型変換 |
| `renderer/src/*.svelte` | サーフェスと各コンポーネント |
| `renderer/src/element.js` | `a2ui-svelte-surface` カスタム要素（Shadow DOM に Svelte をマウント） |
| `client.js` | DSH クライアント側: `conversation.chat.markdown.fence` の `a2ui` レイヤー |
| `index.js` | DSH ホスト側エントリ（クライアント描画のみ） |

### DSH との接続

- `client.js` は `ctx.slots.register({ name: 'conversation.chat.markdown.fence', key: 'a2ui', id: '@local/a2ui-svelte/a2ui' }, …)` を登録します。ストリーミング中は `children`（通常のコードブロック）を返し、確定後に `a2ui-svelte-surface` 要素を描画します。
- ボタンのイベントアクションでは `ctx.remote.session.prompt({ sessionId, mode: 'queue', content: [{ type: 'text', text }], requestId, clientTimeZone })` を呼びます。失敗するとサーフェス内にエラーを表示します。
- `dist/client.js` はビルド生成物です。`client.js` や `renderer/src/` を変えたら `pnpm build` し直してください。

## ライセンス・出典

- このプラグインの独自コード: MIT（リポジトリ直下の LICENSE に準じる）。
- バンドルに含む Svelte 5 ランタイム: MIT。ビルド生成物の先頭に表示を残しています。
- プロトコル仕様と基本カタログ定義: [a2ui-project/a2ui](https://github.com/a2ui-project/a2ui)（Apache-2.0）。仕様の記述とスキーマを参照して実装し、リポジトリのコードは同梱していません。
