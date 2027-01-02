// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の「ROM のあるところ」（8000h〜FFFFh。頁 0 が 8000h、頁 1〜21 が C000h の切り替え）を作る。
//
// 働きは JavaScript がまねるので、ここにあるのは、CPU が実際に動かす短い命令の並びだけ。プログラムが ROM の
// 入口を呼ぶと、CPU はそこで止まり（ブレークポイント）、machine.js が働きをまねてから、戻りの命令（Stub.Return）へ
// 進める。空きは疑似乱数で埋める（ROM の中身を乱数の種にするプログラムがある）。
import { Font } from "./font.js";

/** 頁の大きさと数（PC-G850V と同じ 22 頁にする。ROM の形の見分け core.js の romFamily でも PC-G850 系になる）。 */
export const PageSize = 0x4000,
  Pages = 22;

/** CPU が実際に動かす、短い命令の並び（頁 0）。 */
export const Stub = {
  Work: 0x8000, // JavaScript が働いている間、時間を過ごすところ（JR 自分）
  Wait: 0x8010, // キーを待つ間、時間を過ごすところ（番地が変わるので、待っていると見分けられる）
  Return: 0x8020, // RET
};
/** Stub.Wait の終わり（この番地の前まで）。 */
export const WaitEnd = Stub.Wait + 8;

/**
 * 割り込みの処理（RAM の 0038h の JP の飛び先。純正の ROM で PEEK して見た番地）。要因を消して戻るだけの、
 * この本体の命令：PUSH AF、IN A,(16h)、OUT (16h),A、POP AF、EI、RET。
 */
export const InterruptAt = 0xbc37;
const InterruptCode = [0xf5, 0xdb, 0x16, 0xd3, 0x16, 0xf1, 0xfb, 0xc9];

/**
 * 頁 4 の文字の形の並び。純正の ROM を外から試して見た置き方：頁 4 の FFD4h の 2 バイトが並びの番地で、そこから
 * 文字 10h〜F8h の形が 1 文字 5 列（左の列から）ずつ並ぶ（BE62h で出した 20h〜F8h の形と同じ。番地は PC-G850V と
 * 同じ E0D7h）。字の形を ROM から読むプログラムのため。中身はこの本体の字形（font.js）。
 */
export const FontPage = 4,
  FontPointer = 0xffd4,
  FontAt = 0xe0d7;

/** CPU が来たら止めて、JavaScript が受け持つところ。 */
export const Trap = {
  Returned: 0x8030, // JavaScript から呼んだ機械語が戻ったところ
  Reset: 0x93ad, // コアが電源を入れたとき・RESET のときに動かし始める番地（native/g850.cpp の Machine::boot）
  RunMode: 0xbff4, // RUN モードを呼ぶ（RAM の 0000h の JP の飛び先）
};

/**
 * 22 頁のイメージを作る（いつも同じ中身になる）。
 * @returns {Uint8Array} 頁 0〜21 を並べたもの。
 */
export function buildImage() {
  const rom = new Uint8Array(PageSize * Pages);
  let x = 0x2c4b6d8f;
  for (let i = 0; i < rom.length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    rom[i] = x >>> 11;
  }
  const put = (at, data) => rom.set(data, at - 0x8000);
  put(Stub.Work, [0x18, 0xfe]);
  put(Stub.Wait, [0, 0, 0, 0, 0, 0, 0x18, 0xf8]); // NOP 6 つと、先頭への JR
  put(Stub.Return, [0xc9]);
  put(InterruptAt, InterruptCode);
  const page4 = (at, data) => rom.set(data, FontPage * PageSize + at - 0xc000);
  page4(FontPointer, [FontAt & 0xff, FontAt >> 8]);
  for (let c = 0x10; c < 0xf9; c++) page4(FontAt + (c - 0x10) * 5, Font.subarray(c * 6, c * 6 + 5));
  return rom;
}

/**
 * CPU を止める番地の一覧：8000h〜FFFFh のうち、CPU が動かす並びのほかのすべて。どの頁が見えていても同じ。
 * @returns {Uint32Array}
 */
export function trapAddresses() {
  const run = new Set();
  for (const [from, length] of [
    [Stub.Work, 2],
    [Stub.Wait, 8],
    [Stub.Return, 1],
    [InterruptAt, InterruptCode.length],
  ])
    for (let i = 0; i < length; i++) run.add(from + i);
  const list = [];
  for (let a = 0x8000; a < 0x10000; a++) if (!run.has(a)) list.push(a);
  return Uint32Array.from(list);
}
