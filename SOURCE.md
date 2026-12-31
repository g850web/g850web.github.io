# ソースの案内

[README](README.md) ・ [README (English)](README_en.md)

`docs/` がそのまま公開するページです。JavaScript はモジュール（ES modules）をそのまま使い、変換やまとめる作業はありません。ファイルを直してページを読み直せば、すぐに確かめられます。

## 動きの流れ

1. `index.html` が `js/app.js` を読みます。
2. `app.js` の `boot()` が、コア（`g850core.wasm`）と、保存した ROM を読み、本体を作り、前回の続きに戻します。ROM がなければ（「ROM なしで始める」を選んだときも）、ROM を使わない内蔵の本体（`js/builtin/`）で動かします。URL にプログラムがあれば（`ui/urlprogram.js`）、続きの上に読み込みます（`ui/programs.js`。そのときは RAM の中身を保存しません）。
3. `ui/mainloop.js` の `frame()` が、画面の更新のたびに次のことをします。

```mermaid
%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false, "wrappingWidth": 1000}}}%%
flowchart LR
  A[コントローラーを読む] --> B[本体を進めて音を鳴らす]
  B --> C[液晶のドットの濃さを決める]
  C --> D[画面に描く]
```

公開したサイトでは、`docs/sw.js`（Service Worker）がすべてのファイルをブラウザに残し、次からはそれで開きます。新しい版は、ファイルがすべてそろってから、ページを閉じたときか「更新」を押したときに切り替わります。

画面のキー、PC のキーボード、貼り付け、コントローラーは、どれも `keyboard.js` の `KeyInput` を通って本体に届きます。`KeyInput` は、キーを押す・離すを、ROM が読み取れる長さ（Windows・Linux 版と同じサイクル数）だけ保ちます。

いまの状態（本体、ROM、起動したか、一時停止しているか、読み込みの途中か、最後に読み込んだプログラム、URL のプログラムで開いたか など）は、`ui/machine.js` の `app` にまとめてあります。

## コア（`native/` と `core.js`）

`native/` は、Windows・Linux 版の PC-G850 エミュレータの `src/native` と同じファイルです。ただし、内蔵の本体のための呼び出し口（`web_api.cpp` と、`g850.h` の `io_in()`・`vram()`・`key_state()` など）は Web 版だけにあります。Z80（`z80.c`）と、PC-G850 の本体（`g850.cpp`。ポート、液晶、キー、割り込み、タイマー、ブザー）と、C の呼び出し口（`api.cpp`）があります。`sio.h` は 11 ピンの SIO の相手で、Windows・Linux 版と同じに持っていますが、Web 版ではつないでいません。`tools/build.sh` が Emscripten で `docs/g850core.js` と `docs/g850core.wasm` にします。

`core.js` の `Core` が、この呼び出し口を JavaScript から使う形にします。本体は PC-G850 系なら 8MHz、液晶は 144×48 ドット（PC-E200 系・G813・G815 は 4MHz、144×32 ドット。ROM の中身で系統を見分ける）、RAM は 32KB（0000h〜7FFFh）です。状態の保存（`snapshot()`・`restore()`）は RAM と本体の中身をまとめたもので、`ui/saving.js` がブラウザに残します。

## `docs/js/`：ページの部品によらない処理

| ファイル | 中身 |
|---|---|
| `app.js` | 始まり。起動だけをする |
| `core.js` | コア（wasm）の呼び出し、ROM の系統の見分け、系統ごとの違い（クロック、液晶の行、BASIC キー、ROM の命令の表） |
| `keyboard.js` | キーの名前とコード（g800 の順）、記号を打つときのキー、キー入力の待ち行列（`when()` で本体の様子を待つ） |
| `loader.js` | プログラムのファイルの読み込み（BAS・BIN・HEX・.g850 の見分け、置き方、実行）、インテル HEX を書く |
| `basicfile.js` | テキストの BASIC と本体の形の行き来（内蔵の本体の `tokenizer.js` を使う）、RAM の BASIC と機械語の区画の大きさを読む |
| `package.js` | .g850 ファイル（機械語の区画と BASIC。PC 版と同じ形）を読む・作る |
| `romload.js` | ROM を使っているときの読み込み（純正のモニタと BASIC に `MON`・`USER`・`G`・`RUN` をキーで打つ） |
| `share.js`・`qr.js` | 共有する URL（圧縮、短縮 URL）、X に付ける画像、QR コード |
| `bindings.js`・`gamepad.js` | キーの割り当て、コントローラーの読み取り |
| `audio.js`・`audio-worklet.js` | 音（後者は音のスレッドで動く） |
| `screen.js` | 画面全体。表示の切り替え、押した位置からキーを探すこと、押したキーの絵 |
| `afterimage.js` | 液晶のドットの濃さの変わり方（実機に近い残像） |
| `lcd.js` | 液晶のドットと表示シンボルの描き方 |
| `layout.js`・`casedraw.js` | 系統ごと（PC-G850 系・E200 系・G815）のケースの色と位置の表と外観の一覧（Windows・Linux 版の `PocketLayout.cs` から）、ケースとキーの描き方（`PocketView.cs` から） |
| `store.js` | ブラウザの中への保存 |
| `recorder.js` | 録画 |
| `lang.js` | 日本語と英語の切り替え |

## `docs/js/ui/`：ボタンとウィンドウ

| ファイル | 中身 |
|---|---|
| `dom.js`・`message.js` | 要素を取る・ボタンに動きを付ける、知らせる文 |
| `machine.js` | 動かしている本体と、いまの状態（`app`） |
| `mainloop.js` | メインループ |
| `controls.js` | タッチ、PC のキーボード、貼り付け、コントローラー |
| `touchpad.js` | 「ゲーム」の表示の十字キーとボタン |
| `view.js` | 表示の切り替え |
| `volume.js` | 音のボタンと音量の調整 |
| `toolbar.js` | 一時停止、残像、リセット、初期化 |
| `saving.js` | 本体の状態の保存（ROM ごと）、タブの間の引き継ぎ |
| `urlprogram.js` | URL のプログラムの指定（`bas=`・`z=`・`reserve=` など）を読む、URL のファイルを読む（控えを残す）、ほかのファイルが使う `params`（`view=` は `view.js`、`rom=` は `romwindow.js`、`lang=` は `index.html` の初めのスクリプトが読む） |
| `romwindow.js` | ROM と外観を選ぶ画面、ROM に合う外観にする |
| `programs.js` | プログラムの読み込みと、もう一度の実行を始める |
| `loadwindow.js` | プログラムを読み込む画面、ページに落としたファイル |
| `savewindow.js` | プログラムを保存する画面 |
| `sharewindow.js`・`xwindow.js` | URL・QR コードで共有する画面、X に投稿する手順 |
| `fields.js` | 入力欄の値を読む |
| `recordwindow.js` | 録画のボタンと保存の画面 |
| `keysettings.js` | キーの割り当ての画面（PC のキーボードとコントローラーのタブ） |
| `homescreen.js` | 全画面、ホーム画面のアイコン |
| `offline.js` | オフラインで使う準備と、新しい版の知らせ |
| `helpwindow.js` | 使い方の画面、言語と画面のテーマ色の切り替え |

## 内蔵の本体（`docs/js/builtin/`）

ROM なしで動かすときの本体です。`BuiltinCore`（`machine.js`）は `Core` を受け継ぎ、ROM の代わりに `image.js` が作る 22 頁のイメージで起動します。8000h〜FFFFh のほとんどの番地はブレークポイントで、CPU がそこへ来ると止まり、JavaScript が働きをまねます。作り方と参考にしたものは [ORIGINALITY.md](ORIGINALITY.md)、ROM を使うときとの違いは [DIFFERENCES.md](DIFFERENCES.md) にあります。

JavaScript の働きは generator（`function*`）で書き、時間（サイクル数）、キーを待つこと、機械語の呼び出しを `yield` で返します。`machine.js` がそれを受けて、CPU を進めるか止めるかを決めます。

| ファイル | 中身 |
|---|---|
| `machine.js` | 本体（`BuiltinCore`）。止まった番地の振り分け、generator の枠、状態の保存 |
| `image.js` | ROM のある所のイメージ（短い命令の並びと疑似乱数）、止める番地 |
| `system.js` | 起動、RAM の初期値、割り込みの番地 |
| `rom.js` | 機械語から呼べる ROM の入口（下の表） |
| `basic.js` | BASIC の本体：プロンプト、入力した行の扱い、実行、エラー |
| `statements.js` | BASIC の文 |
| `expr.js` | 式と関数 |
| `num.js`・`math.js` | 数の形（BCD、内部 12 桁）、四則と関数 |
| `tokenizer.js`・`tables.js` | 中間コードへの変換と `LIST` の形、キーワードと略語の表 |
| `program.js`・`vars.js` | プログラムの区画、変数 |
| `editor.js`・`listview.js` | 行の入力とカーソル、PRO モードの一覧と直す形 |
| `monitor.js` | 機械語モニタ（`MON` の `USER`・`G`）、機械語の区画、インテル HEX の読み取り |
| `drawing.js`・`using.js` | 点と線と円と `PAINT`、`USING` の書式 |
| `screen.js`・`font.js`・`keys.js` | 液晶への文字の出力と表示シンボル、字形、キー |
| `errors.js`・`cpu.js`・`bytes.js` | エラーの番号、レジスタの番号と時間、バイトの読み書き |

機械語から呼べる入口（番地とレジスタの使い方は、ver0「PC-G800 系 IOCS」のもの）：

| 番地 | 働き |
|---|---|
| BE62h・BE5Fh | 1 文字表示（A 文字、D 行、E 桁） |
| BFF1h | 文字列表示（B 文字数、DE 位置、HL 文字列）。下の端では画面を送り、C に送った行の数を返す |
| BFEEh | 同じ文字を B 個表示。下の端でやめ、B に残りの数を返す |
| BFD0h | 点の並びを表示（B バイト数、D 行、HL 点の並び。左の端は E × 6 の下 8 ビット） |
| BFEBh | 画面を 1 行送る |
| BE65h | DE の位置から画面の終わりまでを、1 行下へずらす |
| BE53h・BCFDh | キーを読む（待たない・待つ）。A にキーの番号 |
| BE56h | キーの番号を文字にする |
| BD09h・BD0Fh | 16 進 2 桁・4 桁の入力 |
| C110h | 電源を切る |

## 直すときの決まり

- 画面に出す文は、日本語と英語の両方を書きます。JavaScript では `tr("日本語", "English")`、`index.html` では `lang="ja"` と `lang="en"` の要素です。
- 色は `css/style.css` の初めにある変数を使います。黒と白の 2 組があるので、両方で見え方を確かめます。
- 関数には、すること、引数、戻り値、出す例外を JSDoc で書きます。
- `docs/js/` のファイルは、`ui/` のファイルを使いません（`app.js` だけは例外）。
- `native/` は Windows・Linux 版と同じに保ちます（内蔵の本体のための Web 版だけの部分を除く）。直すときは Windows・Linux 版で直してから写し、`tools/build.sh` でビルドし直します。
- `docs/` の中を変えたら、`node tools/offline.mjs` で、オフラインで使うファイルの一覧（`docs/sw.js`）を作り直します。忘れると、前に開いた人に新しい版が届きません。`node tests/files.test.mjs` で確かめられます。
- `.js` のファイルを足したり消したりしたら、`index.html` の `modulepreload` の一覧も直します。`node tests/files.test.mjs` で、この 2 つの決まりと、import が輪になっていないことを確かめられます。
- `index.html` の CSP は、`<script>` の中身を sha256 の値で許しています。中身を変えたら値も直します（違っていれば `node tests/files.test.mjs` が正しい値を出します）。`index.html` に `style=` と `onclick=` などは書きません。
- 整形は `npx prettier --write docs/index.html docs/js docs/css docs/sw.js tests tools/offline.mjs` です。整形してから一覧を作り直します。
- ROM のファイルは、リポジトリに入れません。ROM を使う試験と `tools/screenshots.py` には、ROM のファイルを引数で渡します。
