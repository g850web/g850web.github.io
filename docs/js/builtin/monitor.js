// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の機械語モニタ（MON）。使えるのは USER（機械語の区画を取る）と G（番地を呼ぶ）だけ。
//
// 書き方とエラーは説明書のもの。画面の形と、区画を取ったときの RAM の動きは、純正の ROM で打って、画面と PEEK で
// 確かめた：機械語の区画は 0100h から。終わり + 1 を 7FFEh に置き、0100h から後ろにあった RAM ディスクの頭と
// TEXT・BASIC の区画を、そのままずらす（7973h・7975h・79E1h・79E3h も同じだけずらす）。
import { Mode } from "./cpu.js";
import { Area } from "./program.js";
import { Symbol } from "./screen.js";

/** RAM の番地（公開資料のワークエリア）。 */
const At = {
  UserEnd: 0x7ffe, // 機械語の区画の終わり + 1（取っていなければ 0100h）
  Pointers: [0x7973, 0x7975, Area.Start, Area.End], // 区画をずらすと、いっしょにずれる番地
};
/** 機械語の区画の初め。 */
export const UserStart = 0x100;

/** モニタの行で受け付ける操作のキー（ほかの操作のキーは、何もしない）。 */
export const MonitorKeys = new Set(["CLS", "BASIC"]);

/** 機械語モニタ。 */
export class Monitor {
  /** @param {import("./basic.js").Basic} basic */
  constructor(basic) {
    this.basic = basic;
    this.m = basic.m;
    /** エラーを出して、CLS キーを待っているか。 */
    this.error = false;
  }
  /** 区画の終わり（取っていなければ null）。 */
  get userEnd() {
    const end = this.m.r16(At.UserEnd) - 1;
    return end >= UserStart ? end : null;
  }
  /**
   * 機械語の区画の終わりを end にする（FFh なら区画をなくす。0100h の前の番地だから）。後ろの区画をずらす。
   * @param {number} end
   * @returns {boolean} 取れたか（入りきらない・小さすぎるなら何もしない。純正の MEMORY ERROR）。
   */
  reserve(end) {
    const { m } = this,
      from = m.r16(At.UserEnd),
      to = end + 1,
      last = m.r16(Area.End),
      move = to - from;
    // 0100h より前と、BASIC の区画の終わりが変数の区画に重なるのは断る（純正で上限を確かめた）
    if (to < UserStart || last + move >= m.r16(Area.Variables)) return false;
    m.heap.copyWithin(m.ramAt + to, m.ramAt + from, m.ramAt + last + 1);
    m.w16(At.UserEnd, to);
    for (const at of At.Pointers) m.w16(at, m.r16(at) + move);
    this.basic.forgetPlaces(); // 行の番地が変わる（純正も、このあと CONT できない）
    this.basic.view.current = null;
    return true;
  }

  // ---- 入力 ------------------------------------------------------------------------------------
  /** MON：画面を消して見出しを出す。 */
  open() {
    const { screen } = this.m;
    this.error = false;
    screen.clear();
    screen.print("MACHINE LANGUAGE MONITOR");
    screen.newline();
    screen.symbol(Symbol.Run, false);
    screen.symbol(Symbol.Pro, false);
  }
  /**
   * 「*」で 1 行ずつ読んで実行する。BASIC キーで RUN モードに戻る。
   * @param {string[]} [typed] 先に打ったことにする行（機械語の読み込みから）。
   */
  *run(typed = []) {
    const { m, basic } = this,
      { screen, keys } = m;
    for (;;) {
      if (this.error) {
        const key = yield* keys.get();
        if ("key" in key && key.key === "CLS") {
          this.error = false;
          screen.clear();
        }
        continue;
      }
      let got;
      if (typed.length) {
        const text = typed.shift();
        if (screen.x) screen.newline();
        screen.print(`*${text}`);
        screen.newline();
        got = { text };
      } else {
        basic.editor.mark("*"); // 打ち始めるまでカーソルは出ない（純正と同じ）
        got = yield* basic.editor.read({ monitor: true });
      }
      if ("text" in got) yield* this.command(got.text);
      else if (got.key === "CLS") screen.clear();
      else if (got.key === "BASIC") {
        basic.mode = Mode.Run;
        basic.showSymbols();
        screen.clear();
        screen.print("RUN MODE");
        screen.newline();
        basic.mark = true;
        return;
      }
    }
  }
  /** エラーを出す（CLS キーで消すまで待つ）。 @param {string} text */
  fail(text) {
    this.m.screen.print(` ${text}`);
    this.error = true;
  }
  /** 1 行を実行する。 @param {string} text */
  *command(text) {
    const { screen } = this.m;
    // 命令の後ろに空白をはさんでよく、16 進の 4 桁までの番地（前の 0 はいくつでも）が続く。ほかは SYNTAX ERROR
    if (!text) return;
    const found = /^(USER|G) *([0-9A-F]*) *$/.exec(text),
      value = found?.[2] ? parseInt(found[2], 16) : null;
    if (!found || value > 0xffff || (found[1] === "G" && value === null)) return this.fail("SYNTAX ERROR");
    if (found[1] === "G") {
      yield* this.basic.call(value);
      return;
    }
    if (value !== null && !this.reserve(value)) return this.fail("MEMORY ERROR");
    const end = this.userEnd;
    screen.print(end === null ? "FREE:NOT RESERVED" : `FREE:${hex4(UserStart)}-${hex4(end)}`);
    screen.newline();
  }
}

/** 4 桁の 16 進（大文字）。 @param {number} v */
export const hex4 = v => v.toString(16).toUpperCase().padStart(4, "0");

/**
 * インテル HEX を読む。
 * @param {string} text
 * @returns {{at: number, data: number[]}[]} 番地とバイトの並び（レコードの順）。
 * @throws {Error} 形が違う・チェックサムが合わない・64KB を超える番地。
 */
export function parseHex(text) {
  const parts = [];
  for (const [n, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const bytes = /^:([0-9A-Fa-f]{2})+$/.test(line) ? line.slice(1).match(/../g).map(h => parseInt(h, 16)) : null;
    if (!bytes || bytes.length < 5 || bytes.length !== bytes[0] + 5) throw new Error(`line ${n + 1}: not Intel HEX`);
    if (bytes.reduce((a, b) => a + b, 0) & 0xff) throw new Error(`line ${n + 1}: checksum`);
    const type = bytes[3],
      data = bytes.slice(4, -1);
    if (type === 1) break;
    if (type === 0) parts.push({ at: (bytes[1] << 8) | bytes[2], data });
    else if (data.some(b => b)) throw new Error(`line ${n + 1}: address over 64KB`); // 02・04 の上の番地は 0 だけ
  }
  return parts;
}
