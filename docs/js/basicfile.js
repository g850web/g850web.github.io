// SPDX-License-Identifier: GPL-2.0-or-later
// テキストの BASIC のファイルと、RAM の BASIC のプログラム（本体の形）の行き来。
// 本体の形にするのも戻すのも、内蔵の本体の tokenizer.js（純正の ROM で打った行と照らした形）を使う。ROM を使っている
// ときも同じ形になる（PC-E200 系・G813・G815 は、キーワードの表をその ROM から読む：core.keywords）。行の並べ方は、PRO モードで行を打ったときと同じ（番号の順。同じ番号はあとの行）。
import { BasicError } from "./builtin/errors.js";
import { listing, tokenize } from "./builtin/tokenizer.js";

/** RAM の番地：BASIC のプログラムの初め（の前の FFh）と終わりの FFh。 */
const Start = 0x79e1,
  End = 0x79e3;

/**
 * ソースの文字を、本体の文字コードにする（PC 版の TextSource.MachineByte と同じ）。
 * @param {string} ch 1 文字。
 * @returns {number | null} ASCII の 20h〜7Eh（‾ は 7Eh、¥ は 5Ch）、半角カナ（A1h〜DFh）。ほかの文字は null。
 */
function machineByte(ch) {
  const c = ch.codePointAt(0);
  if (c >= 0x20 && c < 0x7f) return c;
  if (ch === "¥") return 0x5c;
  if (ch === "‾") return 0x7e;
  return c >= 0xff61 && c <= 0xff9f ? c - 0xff61 + 0xa1 : null;
}

/**
 * 本体の文字コードを、PC の文字にする（ASCII と半角カナ。ほかは null）。
 * @param {number} b 文字コード。
 * @returns {string | null}
 */
const machineChar = b =>
  b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : b >= 0xa1 && b <= 0xdf ? String.fromCharCode(0xff61 + b - 0xa1) : null;

/**
 * ファイルの中身を文字列にする（UTF-8、だめなら Shift_JIS）。半角カナの並びが、たまたま UTF-8 のアクセント付きの
 * 文字として読めることがあるので、そういう文字だけのときも Shift_JIS で読む。
 * Shift_JIS の TextDecoder が使えない環境では latin1 で読む。
 * @param {Uint8Array} bytes ファイルの中身。
 * @returns {string} 読んだ文字列。
 */
export function decodeText(bytes) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      beyond = text.match(/[^\x00-\x7f]/gu);
    if (beyond?.every(ch => ch >= "\xc0" && ch <= "\u07ff" && ch !== "×" && ch !== "÷")) throw new Error();
    return text;
  } catch {
    try {
      return new TextDecoder("shift_jis").decode(bytes);
    } catch {
      return new TextDecoder("latin1").decode(bytes);
    }
  }
}

/** ソースを本体の形にできないとき（行番号と理由を持つ）。 */
export class SourceError extends Error {}

/**
 * テキストの BASIC を、本体の形の行の並び（.g850 の BASIC と同じ。終わりの FFh はない）にする。行番号のない行・
 * 番号だけの行・空行は省く。先頭の BOM と、1Ah から後ろ（本体の SIO の保存が付ける）は捨て、タブは空白 1 つにする。
 * @param {string} source BASIC のソース（改行は CR LF・CR・LF のどれでもよい）。
 * @param {[string, number][]} [keywords] キーワードの表（core.keywords。省けば PC-G850 の表）。
 * @returns {{basic: Uint8Array, lines: number, unnumbered: number}} basic：行の並び。lines：行の数。unnumbered：省いた、
 *   行番号のない行の数（空行は数えない）。
 * @throws {SourceError} 本体にない文字、行番号が 1〜65279 の外、長すぎる行があるとき。
 */
export function sourceImage(source, keywords) {
  const lines = new Map();
  let unnumbered = 0,
    index = 0;
  for (const raw of source
    .replace(/^\uFEFF/, "")
    .replace(/\x1a[^]*$/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")) {
    index++;
    const line = raw.replace(/\t/g, " ").trim();
    if (!/^\d+\s*[^\d\s]/.test(line)) {
      if (/^\D/.test(line)) unnumbered++;
      continue; // 番号だけの行は、PRO モードでは行を消すことになるので入れない
    }
    let text = "";
    for (const ch of line) {
      const code = machineByte(ch);
      if (code === null)
        throw new SourceError(`${index}: ${ch}`, { cause: { line: index, character: ch } });
      text += String.fromCharCode(code);
    }
    let made;
    try {
      made = tokenize(text, true, keywords);
    } catch (e) {
      if (!(e instanceof BasicError)) throw e;
      throw new SourceError(`${index}: ERROR ${e.number}`, { cause: { line: index, error: e.number } });
    }
    lines.set(made.number, made.body);
  }
  const bytes = [];
  for (const number of [...lines.keys()].sort((a, b) => a - b)) {
    const body = lines.get(number);
    bytes.push(number >> 8, number & 0xff, body.length + 1, ...body, 0x0d);
  }
  return { basic: Uint8Array.from(bytes), lines: lines.size, unnumbered };
}

/**
 * いまの機械語の区画の大きさ（0100h から。区画がなければ 0）。7FFEh は区画の終わりの次の番地。
 * @param {{dump: (address: number, length: number) => Uint8Array}} core 本体（ROM のものでも内蔵のものでも）。
 * @returns {number}
 */
export function areaSize(core) {
  const b = core.dump(0x7ffe, 2);
  return Math.max(0, (b[0] | (b[1] << 8)) - 0x100);
}

/**
 * RAM にある BASIC のプログラム（本体の形）。
 * @param {{dump: (address: number, length: number) => Uint8Array}} core 本体（ROM のものでも内蔵のものでも）。
 * @returns {Uint8Array | null} 行の並び（終わりの FFh はない）。行がない、区画が読めないときは null。
 */
export function programBytes(core) {
  const p = core.dump(Start, 4),
    start = (p[0] | (p[1] << 8)) + 1,
    end = p[2] | (p[3] << 8);
  if (start < 0x100 || end <= start || end > 0x8000) return null;
  const bytes = core.dump(start, end - start);
  let at = 0;
  while (at + 3 <= bytes.length && bytes[at] !== 0xff && bytes[at + 2]) at += 3 + bytes[at + 2];
  return at ? bytes.slice(0, Math.min(at, bytes.length)) : null;
}

/**
 * 本体の形の行の並びを、テキストにする（LIST の形。行の終わりは CR LF）。PC のテキストにない文字（グラフィックの
 * 文字など）は「?」にする。
 * @param {Uint8Array} basic 行の並び（programBytes() の戻り値）。
 * @param {[string, number][]} [keywords] キーワードの表（core.keywords。省けば PC-G850 の表）。
 * @returns {{text: string, lines: number, unknown: number}} unknown：「?」にした文字の数。
 */
export function listText(basic, keywords) {
  let text = "",
    lines = 0,
    unknown = 0;
  for (let at = 0; at + 3 <= basic.length && basic[at] !== 0xff; at += 3 + basic[at + 2]) {
    const body = basic.subarray(at + 3, at + 2 + basic[at + 2]); // 終わりの 0Dh を除く
    let line = "";
    for (const ch of listing(body, keywords)) {
      const c = machineChar(ch.charCodeAt(0));
      if (c === null) unknown++;
      line += c ?? "?";
    }
    text += `${(basic[at] << 8) | basic[at + 1]} ${line}\r\n`;
    lines++;
  }
  return { text, lines, unknown };
}
