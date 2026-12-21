## 同じ3バイトを何文字で表せるか

3バイトの入力 `foo` は、Base16で `666F6F`（6文字）、Base64で `Zm9v`（4文字）になります。違いは、出力1文字が表すビット数です。[RFC 4648 のテストベクトル](https://www.rfc-editor.org/rfc/rfc4648.html#section-10)

```wsr-report
{"template":"bar","title":"データ文字1字が表すビット数","unit":" bit","labels":["Base16","Base32","Base64"],"series":[{"name":"ビット数","values":[4,5,6]}],"description":"パディング文字を除く。","sources":[{"label":"RFC 4648 §§4, 6, 8","url":"https://www.rfc-editor.org/rfc/rfc4648.html"}]}
```

### 入力が1バイトずつ増えるとき

以下は規格の変換規則から計算した文字数です。Base64は末尾を `=` で埋め、改行を含めない条件です。1〜3バイトは4文字、4〜6バイトは8文字になります。

```wsr-report
{"template":"line","title":"入力バイト数と出力文字数","unit":" 文字","labels":["1 B","2 B","3 B","4 B","5 B","6 B"],"series":[{"name":"Base16","values":[2,4,6,8,10,12]},{"name":"Base64","values":[4,4,4,8,8,8]}],"sources":[{"label":"RFC 4648 §4","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-4"},{"label":"RFC 4648 §8","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-8"}]}
```

```wsr-report
{"template":"scale","title":"Base16の出力サイズを試算","description":"初期値は規格の2文字/バイト。倍率を変えた場合は仮定の試算。","quantityLabel":"入力バイト数","quantity":3,"maxQuantity":256,"rateLabel":"1バイトあたりの文字数","rate":2,"resultLabel":"出力文字数","unit":" 文字","sources":[{"label":"RFC 4648 §8","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-8"}]}
```

### Base64で foo を変換する

```wsr-report
{"template":"sequence","title":"3バイトから4文字への変換","steps":[{"label":"入力をビット列にする","detail":"foo → 01100110 01101111 01101111"},{"label":"6ビットずつ区切る","detail":"011001 / 100110 / 111101 / 101111 → 25 / 38 / 61 / 47"},{"label":"対応する文字を読む","detail":"25 → Z、38 → m、61 → 9、47 → v。結果は Zm9v。"}],"sources":[{"label":"RFC 4648 §§4, 10","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-4"}]}
```

```wsr-report
{"template":"code","title":"パディングを含むBase64の文字数","description":"変換規則を使った JavaScript の計算例。入力は0以上の整数。","language":"javascript","code":"function encodedLength(bytes) {\n  return 4 * Math.ceil(bytes / 3);\n}","sources":[{"label":"変換規則 · RFC 4648 §4","url":"https://www.rfc-editor.org/rfc/rfc4648.html#section-4"}]}
```
