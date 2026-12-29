// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体のどの部分からも使う、Z80 のレジスタの番号、時間、働きが待つときの印。
import { CpuHz } from "../core.js";

/** ミリ秒 → サイクル数。 @param {number} value */
export const ms = value => Math.round((value * CpuHz) / 1000);

/** Z80 のレジスタの番号（native/g850.cpp の Machine::reg）。 */
export const R = { A: 0, F: 1, BC: 2, DE: 3, HL: 4, IX: 5, IY: 6, SP: 7, PC: 8, IFF: 15, Halt: 17, Bank: 18 };
/** F のビット。 */
export const Carry = 0x01,
  Zero = 0x40;

/** BASIC のモードと、機械語モニタ。 */
export const Mode = { Run: 1, Pro: 2, Mon: 3 };

/** キーを見る間隔（サイクル）。キーを待つ間は、これだけ時間を過ごしては見る。 */
export const TickCycles = ms(10);
/** 次にキーを見るまで待つ印（yield する）。 */
export const Tick = Symbol("tick");
/** 電源を切り、入るまで待つ印（yield する）。 */
export const PowerOff = Symbol("power off");
