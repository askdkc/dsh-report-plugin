3バイトの入力を Base64 で表すには4文字が必要です。そこに1バイト足すと8文字になります。入力を3バイトずつ処理し、端数があっても出力を4文字単位にそろえるためです。以下は、改行なし、Base64 のパディングありという条件で計算した結果です。

```wsr-report
{"template":"story","title":"入力サイズ別に見る、出力の文字数","description":"同じ入力を Base16 と Base64 に変換したときの出力文字数。1マスが出力の1文字です。","labels":["Base16","Base64"],"unit":"文字","steps":[{"label":"入力が1バイトのとき","detail":"入力 f は Base16 で 66、Base64 で Zg==。Base64 の末尾2文字は、データの端数を示すパディングです。","values":[2,4],"symbols":["66","Zg=="]},{"label":"3バイトでひとまとまり","detail":"入力 foo は Base16 で 666F6F、Base64 で Zm9v。Base64 は最初の4文字を使い切り、パディングがなくなります。","values":[6,4],"symbols":["666F6F","Zm9v"]},{"label":"4バイト目で次の組へ","detail":"入力 foob は Base16 で 666F6F62、Base64 で Zm9vYg==。追加の1バイトが新しい組を使うため、出力はどちらも8文字になります。","values":[8,8],"symbols":["666F6F62","Zm9vYg=="]}],"sources":[{"label":"RFC 4648 §10 · テストベクトル","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-10"},{"label":"RFC 4648 §4 · Base64 の変換規則","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-4"}]}
```
