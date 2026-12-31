// SPDX-License-Identifier: GPL-2.0-or-later
// .g850 ファイル：機械語の領域と BASIC のプログラムを合わせたもの。Windows 版の src/shared/ProgramPackage.cs と同じ形。
// ROM も、ほかの RAM（ファイル、TEXT、変数）も、実行の命令も入っていない（実行の仕方は読み込む側が決める）。
//
//   0  "G850"                 4 バイト
//   4  形式の版（1）          1 バイト
//   5  機種の系統（0 PC-G850 系、1 PC-E200 系、2 G813、3 G815）
//   6  機械語の領域の大きさ   2 バイト、下の桁が先（モニタの USER：0100h〜0100h + 大きさ − 1。0 ならなし）
//   8  機械語のバイト数       2 バイト（0100h から書く。領域の終わりの 00h は省いてある）
//  10  BASIC のバイト数       2 バイト（RAM の形の行：行番号（上の桁が先）、長さ、中身、0Dh。終わりの FFh はない）
//  12  機械語、続けて BASIC の行
import { hex4 } from "./core.js";

/** 形式の版。 */
const Version = 1;
/** 頭の大きさ。 */
const Header = 12;

/**
 * BASIC の行を数える。
 * @param {Uint8Array} b 行の並び。
 * @returns {number} 行の数（形が違えば -1）。
 */
function countLines(b) {
  let n = 0,
    last = 0;
  for (let i = 0; i < b.length; n++) {
    if (i + 3 > b.length) return -1;
    const number = (b[i] << 8) | b[i + 1],
      len = b[i + 2];
    if (number <= last || number > 65279 || len < 1 || i + 3 + len > b.length || b[i + 2 + len] !== 0x0d) return -1;
    last = number;
    i += 3 + len;
  }
  return n;
}

/**
 * .g850 ファイルを読む。
 * @param {Uint8Array} data ファイルの中身。
 * @returns {{family: number, areaSize: number, area: Uint8Array, basic: Uint8Array, lines: number}} area は機械語の区画の中身
 *   （省いた終わりの 00h を足した、区画の大きさ。前の中身を残さないよう、区画は全部書く）。
 * @throws {Error} .g850 の形でないとき（message は理由を表す短い英語：mark・version・family・length・area・lines・empty）。
 */
export function parsePackage(data) {
  const get = at => data[at] | (data[at + 1] << 8);
  if (data.length < Header || String.fromCharCode(...data.subarray(0, 4)) !== "G850") throw new Error("mark");
  if (data[4] !== Version) throw new Error("version");
  if (data[5] > 3) throw new Error("family");
  const areaSize = get(6),
    codeLength = get(8),
    basicLength = get(10);
  if (Header + codeLength + basicLength !== data.length) throw new Error("length");
  if (codeLength > areaSize || 0x100 + areaSize > 0x7700) throw new Error("area");
  if (!areaSize && !basicLength) throw new Error("empty"); // PC 版も、区画も BASIC もなければ作らない
  const basic = data.slice(Header + codeLength),
    lines = countLines(basic);
  if (lines < 0) throw new Error("lines");
  const area = new Uint8Array(areaSize);
  area.set(data.subarray(Header, Header + codeLength));
  return { family: data[5], areaSize, area, basic, lines };
}

/**
 * .g850 を実行する命令。BASIC の行があれば RUN、なければ機械語を CALL する。区画がすべて 00h なら呼ばない（PC 版と同じ）。
 * @param {{area: Uint8Array, basic: Uint8Array}} pkg parsePackage() の結果。
 * @param {number} at CALL する番地。
 * @returns {string | null} 打つ命令（改行なし）。実行するものがなければ null。
 */
export function runCommand(pkg, at) {
  if (pkg.basic.length) return "RUN";
  return pkg.area.some(b => b) ? `CALL &H${hex4(at)}` : null;
}

/**
 * .g850 ファイルを作る（parsePackage() の逆。PC 版の「ステータス保存」と同じ形）。区画の終わりの 00h は省く。
 * @param {Uint8Array} area 機械語の区画の中身（0100h から、区画の大きさだけ。なければ空）。
 * @param {Uint8Array} basic BASIC の行の並び（終わりの FFh はない。なければ空）。
 * @param {number} [family=0] 系統の番号（core.js の PackageFamilies の添え字。0 は PC-G850 系）。
 * @returns {Uint8Array} ファイルの中身。
 */
export function makePackage(area, basic, family = 0) {
  let code = area.length;
  while (code && !area[code - 1]) code--;
  const out = new Uint8Array(Header + code + basic.length),
    put = (at, v) => out.set([v & 0xff, v >> 8], at);
  out.set([0x47, 0x38, 0x35, 0x30, Version, family]); // "G850"、版、系統
  put(6, area.length);
  put(8, code);
  put(10, basic.length);
  out.set(area.subarray(0, code), Header);
  out.set(basic, Header + code);
  return out;
}
