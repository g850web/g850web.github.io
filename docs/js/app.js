// SPDX-License-Identifier: GPL-2.0-or-later
// PC-G850 Web エミュレータ PokeComG850Web の始まり。ボタンやウィンドウは ui/ の各ファイルが受け持ち、ここは起動だけをする。
import createG850 from "../g850core.js";
import "./ui/controls.js";
import "./ui/homescreen.js";
import "./ui/helpwindow.js";
import { loadBindings } from "./ui/keysettings.js";
import { app, input, newCore, screen, sound } from "./ui/machine.js";
import { startLoop } from "./ui/mainloop.js";
import { hideMessage, notify } from "./ui/message.js";
import { startOffline } from "./ui/offline.js";
import { updateRecordButton } from "./ui/recordwindow.js";
import { loadRom, openAppearance, showRomWindow } from "./ui/romwindow.js";
import { openSaved, startSaving } from "./ui/saving.js";
import { openAfterimage } from "./ui/toolbar.js";
import { layout, openView } from "./ui/view.js";
import { openSound } from "./ui/volume.js";
import { tr } from "./lang.js";

/**
 * 起動する：コア（wasm）と保存した ROM を読んで本体を作り、保存した状態から続ける。ROM がなければ、ROM の画面を出す。
 * @returns {Promise<void>}
 * @throws {Error} コアや ROM を読み込めない、本体を作れないとき（呼ぶ側が知らせる）。
 */
async function boot() {
  notify(tr("準備しています…", "Getting ready…"), false, true);
  app.mod = await createG850({ locateFile: f => new URL("../" + f, import.meta.url).href });
  app.rom = await loadRom();
  newCore();
  hideMessage(); // 「準備しています…」を消す
  layout();
  startLoop();
  await openSaved(false);
  app.booted = true;
  await startSaving();
  if (!app.core) {
    notify(tr("ROM を選んでください。", "Choose a ROM."));
    showRomWindow();
  }
}

(async () => {
  await openView();
  await openAppearance();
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
};
