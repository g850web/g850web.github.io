# ソースの案内

[README](README.md) ・ [README (English)](README_en.md)

`docs/` がそのまま公開するページです。JavaScript はモジュール（ES modules）をそのまま使い、変換やまとめる作業はありません。ファイルを直してページを読み直せば、すぐに確かめられます。

## 動きの流れ

1. `index.html` が `js/app.js` を読みます。
2. `app.js` の `boot()` が、コア（`g850core.wasm`）と、保存した ROM を読み、本体を作り、前回の続きに戻します。ROM がなければ、ROM を選ぶ画面を出して待ちます（ROM を選ぶと、ページを読み直して起動します）。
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

いまの状態（本体、ROM、起動したか、一時停止しているか）は、`ui/machine.js` の `app` にまとめてあります。

## コア（`native/` と `core.js`）

`native/` は、Windows・Linux 版の PC-G850 エミュレータの `src/native` と同じファイルです。Z80（`z80.c`）と、PC-G850 の本体（`g850.cpp`。ポート、液晶、キー、割り込み、タイマー、ブザー）と、C の呼び出し口（`api.cpp`）があります。`tools/build.sh` が Emscripten で `docs/g850core.js` と `docs/g850core.wasm` にします。

`core.js` の `Core` が、この呼び出し口を JavaScript から使う形にします。本体は 8MHz で数え、液晶は 144×48 ドット、RAM は 32KB（0000h〜7FFFh）です。状態の保存（`snapshot()`・`restore()`）は RAM と本体の中身をまとめたもので、`ui/saving.js` がブラウザに残します。

## `docs/js/`：ページの部品によらない処理

| ファイル | 中身 |
|---|---|
| `app.js` | 始まり。起動だけをする |
| `core.js` | コア（wasm）の呼び出し、ROM の形の見分け |
| `keyboard.js` | キーの名前とコード（g800 の順）、記号を打つときのキー、キー入力の待ち行列 |
| `bindings.js`・`gamepad.js` | キーの割り当て、コントローラーの読み取り |
| `audio.js`・`audio-worklet.js` | 音（後者は音のスレッドで動く） |
| `screen.js` | 画面全体。表示の切り替え、押した位置からキーを探すこと、押したキーの絵 |
| `afterimage.js` | 液晶のドットの濃さの変わり方（実機に近い残像） |
| `lcd.js` | 液晶のドットと表示シンボルの描き方 |
| `layout.js`・`casedraw.js` | ケースの色と位置の表（Windows・Linux 版の `PocketLayout.cs` から）、ケースとキーの描き方（`PocketView.cs` から） |
| `store.js` | ブラウザの中への保存 |
| `recorder.js` | 録画 |
| `lang.js` | 日本語と英語の切り替え |

## `docs/js/ui/`：ボタンとウィンドウ

| ファイル | 中身 |
|---|---|
| `dom.js`・`message.js` | 要素を取る・ボタンに動きを付ける、知らせる文 |
| `machine.js` | 動かしている本体と、いまの状態（`app`）、外観の一覧 |
| `mainloop.js` | メインループ |
| `controls.js` | タッチ、PC のキーボード、貼り付け、コントローラー |
| `touchpad.js` | 「ゲーム」の表示の十字キーとボタン |
| `view.js` | 表示の切り替え |
| `volume.js` | 音のボタンと音量の調整 |
| `toolbar.js` | 一時停止、残像、リセット、初期化 |
| `saving.js` | 本体の状態の保存（ROM ごと）、タブの間の引き継ぎ |
| `urlprogram.js` | URL の指定（`view=`・`lang=`）を読む |
| `romwindow.js` | ROM と外観を選ぶ画面 |
| `recordwindow.js` | 録画のボタンと保存の画面 |
| `keysettings.js` | キーの割り当ての画面（PC のキーボードとコントローラーのタブ） |
| `homescreen.js` | 全画面、ホーム画面のアイコン |
| `offline.js` | オフラインで使う準備と、新しい版の知らせ |
| `helpwindow.js` | 使い方の画面、言語と画面のテーマ色の切り替え |

## 直すときの決まり

- 画面に出す文は、日本語と英語の両方を書きます。JavaScript では `tr("日本語", "English")`、`index.html` では `lang="ja"` と `lang="en"` の要素です。
- 色は `css/style.css` の初めにある変数を使います。黒と白の 2 組があるので、両方で見え方を確かめます。
- 関数には、すること、引数、戻り値、出す例外を JSDoc で書きます。
- `docs/js/` のファイルは、`ui/` のファイルを使いません（`app.js` だけは例外）。
- `native/` は Windows・Linux 版と同じに保ちます。直すときは Windows・Linux 版で直してから写し、`tools/build.sh` でビルドし直します。
- `docs/` の中を変えたら、`node tools/offline.mjs` で、オフラインで使うファイルの一覧（`docs/sw.js`）を作り直します。忘れると、前に開いた人に新しい版が届きません。`node tests/files.test.mjs` で確かめられます。
- `.js` のファイルを足したり消したりしたら、`index.html` の `modulepreload` の一覧も直します。`node tests/files.test.mjs` で、この 2 つの決まりと、import が輪になっていないことを確かめられます。
- `index.html` の CSP は、`<script>` の中身を sha256 の値で許しています。中身を変えたら値も直します（違っていれば `node tests/files.test.mjs` が正しい値を出します）。`index.html` に `style=` と `onclick=` などは書きません。
- 整形は `npx prettier --write docs/index.html docs/js docs/css docs/sw.js tests tools/offline.mjs` です。整形してから一覧を作り直します。
- ROM のファイルは、リポジトリに入れません。ROM を使う試験と `tools/screenshots.py` には、ROM のファイルを引数で渡します。
