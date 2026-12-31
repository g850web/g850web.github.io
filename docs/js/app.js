// SPDX-License-Identifier: GPL-2.0-or-later
// PC-G850 Web エミュレータ PokeComG850Web の始まり。ボタンやウィンドウは ui/ の各ファイルが受け持ち、ここは起動だけをする。
import createG850 from "../g850core.js";
import "./ui/controls.js";
import "./ui/homescreen.js";
import "./ui/helpwindow.js";
import { loadBindings } from "./ui/keysettings.js";
import "./ui/loadwindow.js";
import "./ui/savewindow.js";
import "./ui/xwindow.js";
import { app, input, newCore, screen, sound } from "./ui/machine.js";
import { startLoop } from "./ui/mainloop.js";
import { hideMessage, notify } from "./ui/message.js";
import { startOffline } from "./ui/offline.js";
import { updateRecordButton } from "./ui/recordwindow.js";
import { loadRom, openAppearance } from "./ui/romwindow.js";
import { planProgram, startProgram, startReserve } from "./ui/programs.js";
import { openSaved, startSaving } from "./ui/saving.js";
import { openAfterimage } from "./ui/toolbar.js";
import { programFromUrl } from "./ui/urlprogram.js";
import { layout, openView } from "./ui/view.js";
import { openSound } from "./ui/volume.js";
import { tr } from "./lang.js";

/**
 * 起動する：コア（wasm）と保存した ROM を読んで本体を作り、保存した状態から続ける。ROM がなければ内蔵の本体で動かす。
 * URL にプログラムがあれば、続きの上に読み込む（そのときは、RAM の中身をこの端末に保存しない）。URL のプログラムが
 * 読めないときは知らせるだけで、起動は続ける。
 * @returns {Promise<void>}
 * @throws {Error} コアや ROM を読み込めない、本体を作れないとき（呼ぶ側が知らせる）。
 */
async function boot() {
  notify(tr("準備しています…", "Getting ready…"), false, true);
  app.mod = await createG850({ locateFile: f => new URL("../" + f, import.meta.url).href });
  app.rom = await loadRom();
  newCore();
  await openAppearance(); // ROM の系統の外観にする
  hideMessage(); // 「準備しています…」を消す
  layout();
  startLoop(); // URL のファイルを待つ間も、本体の絵は出しておく

  let program = null,
    problem = false; // エラーを知らせているか（続きから始めることより大事なので、上書きしない）
  try {
    const asked = await programFromUrl();
    if (asked && !asked.reserveOnly) planProgram(asked.name, asked.bytes, asked.options); // 読み込めないものは、ここで断る
    program = asked;
  } catch (e) {
    notify(e.message, true);
    problem = true;
  }
  app.programSession = !!program && !program.reserveOnly;
  await openSaved(problem);
  app.booted = true;
  await startSaving();

  if (program?.reserveOnly) startReserve(program.options.reserve);
  else if (program) {
    // iPhone の「ホーム画面に追加」で、アイコンの名前の初めの値になる。
    document.querySelector("meta[name=apple-mobile-web-app-title]").content = program.name.replace(/\.\w+$/, "");
    if (await startProgram(program.name, program.bytes, program.options, program.url)) app.urlProgram = app.lastProgram;
  }
}

(async () => {
  await openView();
  await openAfterimage();
  await loadBindings();
  updateRecordButton();
  await openSound();
  try {
    await boot();
  } catch (e) {
    notify(e.message, true);
    console.error(e);
  }
  startOffline(); // 起動できなかったときも、直した版を受け取れるようにする
})();

// 試験と調べもの用（ブラウザのコンソールから使う）。
window.g850 = {
  get core() {
    return app.core;
  },
  input,
  screen,
  sound,
  startProgram,
};
