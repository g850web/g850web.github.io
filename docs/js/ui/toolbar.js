// SPDX-License-Identifier: GPL-2.0-or-later
// 上に並ぶボタンのうち、一時停止・リセット・残像と、使い方の画面の「本体を初期化する」。
import { tr } from "../lang.js";
import * as store from "../store.js";
import { $, onClick } from "./dom.js";
import { afterimage, app, input, newCore, sound } from "./machine.js";
import { notify } from "./message.js";
import { forgetState } from "./saving.js";

// ---- 一時停止 ----------------------------------------------------------------------------------
/** 一時停止のボタンの絵と説明を、止めているかに合わせる。 */
export function updatePauseButton() {
  $("btnPause").textContent = app.paused ? "▶" : "⏸";
  $("btnPause").title = app.paused ? tr("再開", "Resume") : tr("一時停止", "Pause");
}

/** 一時停止していたら再開する（リセットのとき）。 */
export function resume() {
  app.paused = false;
  updatePauseButton();
}

onClick("btnPause", () => {
  app.paused = !app.paused;
  input.unholdAll();
  updatePauseButton();
  notify(app.paused ? tr("一時停止しました。", "Paused.") : tr("再開しました。", "Resumed."));
});

// ---- 残像 --------------------------------------------------------------------------------------
/** 残像のボタンの色と説明を、実機に近い残像を使っているかに合わせる。 */
export function updateAfterimageButton() {
  const button = $("btnAfterimage");
  button.classList.toggle("primary", afterimage.real);
  button.setAttribute("aria-pressed", String(afterimage.real));
  button.title = afterimage.real
    ? tr("実機に近い残像（いまは ON）", "Afterimage like the real machine (now on)")
    : tr("実機に近い残像（いまは OFF）", "Afterimage like the real machine (now off)");
}

onClick("btnAfterimage", () => {
  afterimage.real = !afterimage.real;
  updateAfterimageButton();
  store.set("afterimage", afterimage.real);
  notify(
    afterimage.real
      ? tr("実機に近い残像を ON にしました。", "Afterimage like the real machine: on.")
      : tr("実機に近い残像を OFF にしました。", "Afterimage like the real machine: off."),
  );
});

/**
 * 残像を、前に選んだ設定にする（起動のとき。選んでいなければ使わない）。
 * @returns {Promise<void>}
 */
export async function openAfterimage() {
  afterimage.real = (await store.get("afterimage")) === true;
  updateAfterimageButton();
}

// ---- リセット ----------------------------------------------------------------------------------
/** リセットボタン：キー入力を捨て、本体をリセットする（RAM は残る。ROM なしでは消える）。本体がなければ何もしない。 */
export function resetPin() {
  if (!app.core) return;
  input.clear();
  app.core.reset();
  sound.flush();
  resume();
  notify(
    app.core.builtin
      ? tr("リセットしました（ROM なしでは RAM も消えます）。", "Reset (without a ROM the RAM is erased too).")
      : tr("リセットしました（RAM は残ります）。", "Reset (RAM is kept)."),
  );
}

$("btnReset").addEventListener("click", resetPin);

onClick("btnFresh", async () => {
  if (!app.booted || !app.core) return;
  if (
    !confirm(
      tr(
        "本体を初期化します。RAM の中身（BASIC のプログラムなど）はすべて消えます。よろしいですか？",
        "This erases everything in RAM, including BASIC programs, and starts the machine afresh. Go ahead?",
      ),
    )
  )
    return;
  input.clear();
  newCore();
  resume();
  await forgetState();
  notify(tr("初期化しました。", "Started afresh."));
});
