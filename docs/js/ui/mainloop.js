// SPDX-License-Identifier: GPL-2.0-or-later
// メインループ：毎フレーム、本体を進めて画面に描く。
import { CpuHz } from "../core.js";
import { pollPads } from "./controls.js";
import { updateKeySettings } from "./keysettings.js";
import { afterimage, app, input, screen, sound } from "./machine.js";
import { notify } from "./message.js";
import { recordFrame } from "./recordwindow.js";
import { updateTouchPad } from "./touchpad.js";
import { drawnRatio, layout } from "./view.js";

/** 貼り付けの続きが待っているとき（待ち行列にキーがこれより多いとき）に、本体を進める速さの倍率。 */
const PasteSpeed = 8,
  PasteQueue = 8;

/** 前のフレームの時刻（ミリ秒）。まだ描いていなければ 0。 */
let lastFrame = 0;

/**
 * メインループ（requestAnimationFrame から毎フレーム呼ぶ）。本体を進め、液晶を描く。
 * 一時停止中は本体を進めず、描くだけ。本体の例外は知らせる。
 * @param {number} now いまの時刻（ミリ秒、requestAnimationFrame が渡す）。フレームの間は 100 ミリ秒までとして数える。
 */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = lastFrame ? Math.min(now - lastFrame, 100) / 1000 : 1 / 60;
  lastFrame = now;
  if (devicePixelRatio !== drawnRatio) layout(); // 倍率の違う画面へウィンドウを移した
  pollPads();
  updateKeySettings();
  updateTouchPad();
  if (app.booted && !app.paused && app.core) {
    try {
      // 前のフレームから経った時間の分だけ進め、作られた音を鳴らす。貼り付けの間は速く進め、音は捨てる
      // （キーを押す長さは本体の時間で数えるので、ROM には同じに見える）。
      const speed = input.queue.length > PasteQueue ? PasteSpeed : 1;
      input.run(Math.round(CpuHz * dt * sound.pace * speed));
      const samples = app.core.audio();
      if (sound.running && speed === 1) sound.push(samples);
    } catch (e) {
      notify(e.message, true);
    }
  }
  if (app.core) {
    const shade = afterimage.step(app.core, dt),
      symbols = app.core.symbols();
    screen.update(shade, symbols);
    recordFrame(shade, symbols, dt);
  }
  screen.draw();
}

/** メインループを始める（1 回だけ呼ぶ）。 */
export const startLoop = () => requestAnimationFrame(frame);
