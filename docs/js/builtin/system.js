// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の起動と、RAM の作業域の置き方。
//
// 置く値は、公開資料のワークエリアと、純正の ROM でオールリセットしたあとの RAM を PEEK して見たもの。
import { R } from "./cpu.js";
import { InterruptAt, Trap } from "./image.js";
import { Area } from "./program.js";
import { Work } from "./screen.js";
import { VariablesTop } from "./vars.js";

/** RAM の番地（公開資料のワークエリア）。 */
const At = {
  Bank: 0x7900, // ROM の頁
  TextStart: 0x7973, // TEXT の区画の初めと終わり
  TextEnd: 0x7975,
  UserEnd: 0x7ffe, // 機械語エリアの終わり
  Contrast: 0x779c,
};
/** 純正でオールリセットしたあとの、0100h からの中身（RAM ディスクの頭、TEXT と BASIC の区画の FFh）。 */
const DiskHead = [
  0x10, 0x12, 0, 0, 0x01, 0x10, 0x50, 0x43, ...Array(9).fill(0x20), 0, 0x19, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff,
];
const TextAt = 0x119,
  BasicAt = 0x11b;
/**
 * JavaScript から機械語を呼ぶときのスタックの初め。
 * shortcut: 純正の SP の値は公開資料にないので、使われない所を選んだ。機械語が深くスタックを使うと 7Fxxh を壊す。
 */
const StackTop = 0x7ff0;

/** 起動と RAM の作業域。 */
export class System {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
  }
  /** スタックを初めの位置に戻し、割り込みを止める。 */
  resetStack() {
    this.m.set(R.SP, StackTop);
    this.m.mod._g850_set_iff(this.m.handle, 0);
  }
  /** RAM の頭（RST の飛び先）を書く。 */
  vectors() {
    const { m } = this;
    m.store(0, [0xc3, Trap.RunMode & 0xff, Trap.RunMode >> 8]);
    for (const at of [0x08, 0x10, 0x18, 0x20, 0x28, 0x30]) m.w8(at, 0xc9);
    m.store(0x38, [0xc3, InterruptAt & 0xff, InterruptAt >> 8]);
    m.store(0x66, [0xed, 0x45]);
  }
  /** RAM の中身が使えるか（区画の番地がおかしくないか）。 */
  valid() {
    const { m } = this,
      start = m.r16(Area.Start),
      end = m.r16(Area.End),
      vars = m.r16(Area.Variables);
    return (
      m.r8(0) === 0xc3 &&
      start >= 0x100 &&
      start < end &&
      end < vars &&
      vars <= VariablesTop &&
      m.r8(start) === 0xff &&
      m.r8(end) === 0xff
    );
  }
  /** 電源を入れた・RESET：RAM を調べ（使えなければ作り直して）、画面と BASIC を始める。 */
  boot() {
    const { m } = this,
      warm = this.valid();
    if (!warm) this.cold();
    this.vectors();
    m.w8(At.Bank, 1);
    m.set(R.Bank, 1);
    m.portWrite(0x19, 1);
    m.w8(Work.Lock, (m.r8(Work.Lock) & ~4) | 3); // CAPS は点け、カナは消す
    m.portWrite(0x40, 0xa4); // 表示 RAM のとおりに出す（全点灯をやめる）
    m.portWrite(0x40, 0xa6);
    m.portWrite(0x40, 0xaf); // 表示を点ける
    m.screen.shift = 0;
    m.screen.text.fill(0x20);
    for (let bank = 0; bank < 8; bank++) m.screen.writeBytes(0, bank, new Uint8Array(166));
    m.screen.move(0, 0); // 出す位置は RAM に残っているので、左上に戻す
    m.keys.lock(2, true);
    m.basic.boot(warm);
    this.resetStack();
  }
  /** RAM を作り直す（オールリセットと同じ）。 */
  cold() {
    const { m } = this;
    m.heap.fill(0, m.ramAt, m.ramAt + 0x8000);
    m.store(0x100, DiskHead);
    m.w16(At.TextStart, TextAt);
    m.w16(At.TextEnd, TextAt + 1);
    m.w16(Area.Start, BasicAt);
    m.w16(Area.End, BasicAt + 1);
    m.w16(Area.Used, BasicAt + 3);
    m.w16(Area.Variables, VariablesTop);
    m.w16(At.UserEnd, 0x100);
    m.w8(At.Contrast, 5);
    m.w8(Work.Lock, 3);
    m.basic.cold();
  }
}
