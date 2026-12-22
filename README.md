# PC-G850 Web エミュレータ PokeComG850Web

[English](README_en.md)

SHARP のポケットコンピュータ PC-G850 シリーズを、ブラウザで動かすエミュレータです。PC でもスマホでも動きます。

**サイト：<https://g850web.github.io/>**

- **手持ちの ROM で動きます。** PC-G850・G850S・G850V・G850VS の ROM が使えます。ROM は含めていません。選んだ ROM はその端末のブラウザの中だけに保存し、どこにも送りません。
- **見た目を 4 機種から選べます。** ROM とは別に、ケースの色と型番を選べます。
- **RAM の中身を残します。** 10 秒ごとと、ページを離れたときに、ROM ごとに保存します。同じ端末でタブを開き直すと続きから使えます。
- **スマホに対応しています。** 画面のキーを指で押せます。縦持ちではケースを 2 段に分けて表示します。
- **オフラインでも動きます。** 一度開けば、つながらない所でも使えます。
- **表示を選べます。** ケース全体、2 段、画面だけ、ゲーム用（十字キーと 4 つのボタン）。
- **実機に近い残像を出せます。** PC-G850VS を撮って測った値で、ドットがゆっくり消えます。
- **キーの割り当てを変えられます。** PC のキーボードと、コントローラー（ゲームパッド）に対応しています。
- **録画できます。** 画面と音を動画にします。

## 始め方

1. サイトを開くと、ROM を選ぶ画面が出ます。手持ちの ROM ファイル（16KB の頁を並べたもの。先頭に 64 バイトの見出しがあっても読めます）を選びます。
2. ページが読み直されて起動します。初めての ROM では `MEMORY CLEAR O.K.? (Y/N)` と出るので、`Y` を押します。
3. BASIC キー（PC のキーボードでは F1）で RUN と PRO を切り替えます。

ROM は、実機から吸い出したものを使います（吸い出すツール：[pc-g850_tools の RomDump](https://github.com/litchi-gh/pc-g850_tools/tree/main/RomDump)）。ファイルの形式は、Windows・Linux 版の [PC-G850 エミュレータ](https://github.com/litchi-gh/pc-g850_emulator_pockecom/blob/main/docs/manual/02_ROM.md) と同じです。

## キー

文字と数字、記号は、PC のキーボードでそのまま打てます。そのほかのキーの割り当て（変えられます）：

| PC | 本体 | PC | 本体 |
|---|---|---|---|
| Esc | ON/BRK | F6 | CONST |
| F1 | BASIC | F7 | MDF |
| F2 | TEXT | F8 | カナ |
| F3・Home | CLS | F9 | CAPS |
| F4 | 2ndF | Insert | INS |
| F5 | ANS | Delete | SHIFT＋INS（DEL） |
| Enter | ENTER | Backspace | BS |

画面の SHIFT は、次のキーを押すまで押したままになります。

## できないこと（いまの版）

- ROM なしでは動きません。
- プログラムのファイルの読み込み・保存、URL でのプログラムの指定、共有はありません。BASIC のプログラムは、貼り付け（Ctrl+V）で打ち込めます。
- 11 ピンの端子（SIO・プリンタ・カセット）はつながっていません。
- PC-E200 系、PC-G813・G815 などの ROM は使えません。

## 中身

- `docs/`：公開するページ。JavaScript のモジュールをそのまま使います（まとめる作業はありません）。
- `native/`：エミュレーションのコア（Z80 と PC-G850 の機種の部分）。Windows・Linux 版の `src/native` と同じものです。`tools/build.sh` で `docs/g850core.wasm` にします。
- 画面の部品（ケースの絵、液晶、音、保存、表示の切り替えなど）は、PC-E500 Web エミュレータから移して G850 用に直しました。

## ビルドと試験

```sh
tools/build.sh                 # コアを wasm にする（Emscripten が要る）
node tools/offline.mjs         # docs/ を直したら：Service Worker のファイルの一覧を作り直す
node tests/files.test.mjs      # ページのファイルのつながり
node tests/afterimage.test.mjs # 残像
node tests/boot.test.mjs ROMファイル   # 起動、BASIC、状態の保存と復元
uv run --no-project --with playwright python tests/saving_test.py ROMファイル   # タブの間の引き継ぎ（Chrome）
uv run --no-project --with playwright python tests/offline_test.py ROMファイル  # オフラインと更新（Chrome）
```

手元で開くときは、`docs/` を配るサーバー（たとえば `python -m http.server -d docs`）を立てて `http://localhost:8000/` を開きます。

## ライセンス

GPL-2.0-or-later（[LICENSE](LICENSE)）。中に含む第三者のコードは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

SHARP、PC-G850 は各社の商標です。このプロジェクトはシャープ株式会社とは関係がありません。
