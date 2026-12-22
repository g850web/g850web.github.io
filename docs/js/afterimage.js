// SPDX-License-Identifier: GPL-2.0-or-later
// 液晶のドットの濃さの、時間による変わり方。「実機に近い残像」を使うかどうかを選べる。
//
// 実機に近い残像は、Windows 版の LcdMotion.cs と同じ式と値。PC-G850VS を毎秒 120 コマで撮って測った：ドットごとの状態 u が、
// 駆動（点 1、消 0）を時定数 RealTau（点く・消えるとも同じ）で追い、見える濃さは光の量で f(u) = u^p / (u^p + k (1−u)^p)。
// 半分点滅で 0.36、1/3 で 0.12、2/3 で 0.69 になる。駆動は液晶が行を選んだときのもの（Core.scan()）なので、走査の整数分の 1 に
// 近い点滅は、実機と同じく流れる縞になる。
import { Height, Width } from "./core.js";
import { Glass, Ink } from "./layout.js";

/** 実機に近い残像の時定数（秒）と、見える濃さの曲線の値。 */
const RealTau = 0.086,
  CurveP = 2.06,
  CurveK = 1.66,
  CurveSteps = 1024;
/** 残像を使わないときの時定数（秒）。描きかけの絵や、速い点滅がちらつかない程度に、少しだけなめらかにする。 */
const SmoothSeconds = 0.02;

/**
 * 状態 u（CurveSteps 段）から、描く濃さ（0〜255、ガラスとインクの色を混ぜる割合）への表。
 * f(u) は光の量なので、ガラスとインクの色から、その光の量になる混ぜ方（sRGB）に直す。
 * @returns {Float32Array}
 */
function makeShades() {
  const linear = c => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4),
    encode = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055),
    light = c => 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
  const glass = light(Glass),
    ink = light(Ink),
    e0 = encode(glass),
    e1 = encode(ink);
  return Float32Array.from({ length: CurveSteps }, (_, i) => {
    const u = i / (CurveSteps - 1),
      up = u ** CurveP,
      dark = u >= 1 ? 1 : up / (up + CurveK * (1 - u) ** CurveP);
    return Math.min(255, Math.max(0, (255 * (e0 - encode(glass - dark * (glass - ink)))) / (e0 - e1)));
  });
}
const Shades = makeShades();

/** 液晶のドットの濃さ。毎フレーム step() を呼び、戻り値を Screen.update() に渡す。 */
export class Afterimage {
  constructor() {
    /** ドットごとの、描く濃さ（0〜255）。 */
    this.shade = new Float32Array(Width * Height);
    /** ドットごとの状態 u（0〜1）。実機に近い残像のときだけ使う。 */
    this.state = new Float32Array(Width * Height);
    /** コアから読んだ、点灯の割合（0〜255）。 */
    this.driven = new Uint8Array(Width * Height);
    this.on = false;
  }
  /**
   * 実機に近い残像を使うか。
   * @returns {boolean}
   */
  get real() {
    return this.on;
  }
  set real(on) {
    if (on && !this.on) this.starting = true; // 使っていなかった間の分は数えず、いまの絵から始める
    this.on = on;
  }
  /**
   * 濃さを進める。
   * @param {import("./core.js").Core} core 本体。
   * @param {number} dt 前に呼んでからの時間（秒）。
   * @returns {Float32Array} ドットごとの濃さ（0〜255。毎回同じ配列）。
   */
  step(core, dt) {
    if (!this.on) this.smooth(core.duty(this.driven), dt);
    else {
      core.scan(this.driven);
      if (this.starting) {
        this.state.forEach((_, i) => (this.state[i] = this.driven[i] / 255));
        this.starting = false;
      }
      this.settle(this.driven, Math.min(dt, 1));
    }
    return this.shade;
  }
  /**
   * 残像を使わないとき：点灯していた時間の割合に、少しだけなめらかに近づける。
   * @param {Uint8Array} duty 点灯していた時間の割合（Core.duty()）。
   * @param {number} dt 秒。
   */
  smooth(duty, dt) {
    const follow = 1 - Math.exp(-dt / SmoothSeconds),
      { shade } = this;
    for (let i = 0; i < duty.length; i++) {
      const value = shade[i] + (duty[i] - shade[i]) * follow;
      shade[i] = Math.abs(value - duty[i]) < 2 ? duty[i] : value;
    }
  }
  /**
   * 実機に近い残像：状態 u を、行が選ばれたときの点・消に向けて dt 秒進める。
   * @param {Uint8Array} scan 走査で行が選ばれたときに点いていた割合（Core.scan()）。
   * @param {number} dt 秒。
   */
  settle(scan, dt) {
    const keep = Math.exp(-dt / RealTau),
      { state, shade } = this;
    for (let i = 0; i < scan.length; i++) {
      const d = scan[i] / 255;
      let u = d + (state[i] - d) * keep;
      if (Math.abs(u - d) < 0.5 / CurveSteps) u = d;
      state[i] = u;
      shade[i] = Shades[Math.round(u * (CurveSteps - 1))];
    }
  }
}
