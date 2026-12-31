// SPDX-License-Identifier: GPL-2.0-or-later
// プログラムのファイルを読み込む手順：種類を決め（BAS・BIN・HEX・.g850）、本体に置いて、実行する。
// ROM を使っているときは純正のモニタと BASIC にキーで打ち（romload.js）、ROM なしなら内蔵の本体に直接置く。
import { sourceImage, SourceError, decodeText } from "./basicfile.js";
import { parseHex } from "./builtin/monitor.js";
import { PackageFamilies, hex4 } from "./core.js";
import { tr } from "./lang.js";
import { parsePackage, runCommand } from "./package.js";
import { romLoad, romLoadPackage, romReserve } from "./romload.js";

/**
 * 中身が文字か（制御文字が改行・タブ・1Ah のほかにない）。
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
const isText = bytes => bytes.every(b => b >= 0x20 || b === 0x09 || b === 0x0a || b === 0x0d || b === 0x1a);

/**
 * ファイルの種類。拡張子で決め、わからなければ中身で決める（文字だけで、HEX の行か行番号で始まるもの。ほかは BIN）。
 * @param {string} name ファイルの名前。
 * @param {Uint8Array} bytes 中身。
 * @returns {"g850" | "hex" | "bin" | "bas"}
 */
export function kindOf(name, bytes) {
  if (/\.g850$/i.test(name) || String.fromCharCode(...bytes.subarray(0, 4)) === "G850") return "g850";
  if (/\.(hex|ihx)$/i.test(name)) return "hex";
  if (/\.bin$/i.test(name)) return "bin";
  if (/\.(bas|txt)$/i.test(name)) return "bas";
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 64));
  if (!isText(bytes)) return "bin";
  if (/^\s*:[0-9A-Fa-f]{10}/.test(head)) return "hex";
  return /^(\uFEFF|\xEF\xBB\xBF)?\s*\d/.test(head) ? "bas" : "bin"; // BASIC なら行番号で始まる
}

/**
 * BIN を置く番地：options.at、なければ 7000.bin のような名前（PC 版と同じ）、なければ 0100h。
 * @param {string} name ファイルの名前。
 * @param {number | null | undefined} at 指定した番地。
 * @returns {number}
 */
export const binAddress = (name, at) =>
  at ?? (/^([0-9A-Fa-f]{4})\.bin$/i.test(name) ? parseInt(name.slice(0, 4), 16) : 0x100);

/**
 * 読み込めなかった理由の言葉（romLoad・core.load などが返す名前ごと）。
 * @param {string} problem 理由の名前。
 * @returns {string}
 */
export function reason(problem) {
  return {
    off: tr("電源を入れてから読み込んでください。", "Turn the machine on first."),
    empty: tr("ファイルに中身がありません。", "The file is empty."),
    range: tr(
      "0100h〜7FFFh に入るように置いてください（0100h より前は本体が使います）。",
      "Place it within 0100h-7FFFh (the machine uses the RAM below 0100h).",
    ),
    memory: tr(
      "入りきりません。BASIC のプログラムや変数を減らしてください。",
      "It does not fit. Make the BASIC program or the variables smaller.",
    ),
    busy: tr(
      "BASIC とモニタに入れませんでした（機械語のプログラムが止まらないときなど）。リセットしてから読み込んでください。",
      "Could not get into BASIC and the monitor (a machine-code program may not stop). Reset and load again.",
    ),
  }[problem];
}

/**
 * プログラムを読み込む手順を作る。ファイルを読んで確かめるところまでで、本体にはまだ何もしない。
 * @param {string} name ファイルの名前。
 * @param {Uint8Array} bytes 中身。
 * @param {{run?: boolean, at?: number | null, call?: number | null, core?: {family: string, keywords?: [string, number][]}}} [options]
 *   run：読み込んだら実行するか（初めは true）。at：BIN を置く番地。call：機械語を呼ぶ番地（BIN は置いた番地、HEX は
 *   いちばん前の番地、.g850 は 0100h が初め）。core：読み込む先の本体（.g850 の系統と BASIC のキーワードの表を合わせる。
 *   省けば PC-G850 系）。
 * @returns {{kind: string, summary: string, call: number | null, range?: number[], load: (input: import("./keyboard.js").KeyInput) => Promise<string | null>}}
 *   kind：種類。summary：読み込んだものの説明。call：呼ぶ番地（BASIC で呼ばないなら null）。range：BIN・HEX の置く
 *   範囲（初めと終わりの番地）。
 *   load：本体に置いて実行する（置けなかった理由の名前を返す。reason() で言葉にする）。
 * @throws {Error} ファイルが読めないとき（知らせる文）。
 */
export function planLoad(name, bytes, { run = true, at = null, call = null, core = null } = {}) {
  const family = core?.family ?? "G850";
  const kind = kindOf(name, bytes);
  if (kind === "g850") {
    let pkg;
    try {
      pkg = parsePackage(bytes);
    } catch (e) {
      throw new Error(tr(`${name} は .g850 として読めません（${e.message}）。`, `${name} is not a valid .g850 file (${e.message}).`));
    }
    if (PackageFamilies[pkg.family] !== family)
      throw new Error(
        tr(
          `${name} は ${familyName(PackageFamilies[pkg.family])} の ROM で作られた .g850 です（今の本体は ${familyName(family)}）。`,
          `${name} was made on a ROM of ${familyName(PackageFamilies[pkg.family])} (this machine is ${familyName(family)}).`,
        ),
      );
    const parts = [];
    if (pkg.lines) parts.push(tr(`BASIC ${pkg.lines} 行`, `BASIC ${pkg.lines} lines`));
    if (pkg.areaSize)
      parts.push(tr(`機械語の区画 0100h〜${hex4(0xff + pkg.areaSize)}h`, `machine-code area 0100h-${hex4(0xff + pkg.areaSize)}h`));
    const command = run ? runCommand(pkg, call ?? 0x100) : null;
    return {
      kind,
      summary: parts.join(tr("、", ", ")),
      call: pkg.basic.length || !pkg.area.some(b => b) ? null : (call ?? 0x100), // runCommand() が呼ばないものは null
      load: input => loadPackage(input, pkg, command),
    };
  }
  if (kind === "bas") {
    let made;
    try {
      made = sourceImage(decodeText(bytes), core?.keywords);
    } catch (e) {
      if (!(e instanceof SourceError)) throw e;
      const { line, character, error } = e.cause;
      throw new Error(
        character
          ? tr(`${name} の ${line} 行目に、本体にない文字「${character}」があります。`, `Line ${line} of ${name} has "${character}", which is not a character of the machine.`)
          : tr(`${name} の ${line} 行目を本体の形にできません（ERROR ${error}）。`, `Line ${line} of ${name} cannot be put into the machine (ERROR ${error}).`),
      );
    }
    if (!made.lines || made.unnumbered > made.lines)
      throw new Error(
        tr(
          `${name} は BASIC のプログラムとして読めません（行番号の付いた行が少なすぎます）。`,
          `${name} does not read as a BASIC program (too few lines start with a line number).`,
        ),
      );
    const pkg = { areaSize: 0, area: new Uint8Array(0), basic: made.basic, lines: made.lines },
      skipped = made.unnumbered ? tr(`。行番号のない ${made.unnumbered} 行は省きました`, `; ${made.unnumbered} lines without a number were left out`) : "";
    return {
      kind,
      summary: tr(`BASIC ${made.lines} 行`, `BASIC ${made.lines} lines`) + skipped,
      call: null,
      load: input => loadPackage(input, pkg, run ? "RUN" : null),
    };
  }
  let parts;
  if (kind === "hex")
    try {
      parts = parseHex(decodeText(bytes));
    } catch (e) {
      throw new Error(tr(`${name} はインテル HEX として読めません（${e.message}）。`, `${name} is not a valid Intel HEX file (${e.message}).`));
    }
  else parts = [{ at: binAddress(name, at), data: bytes }];
  const used = parts.filter(p => p.data.length);
  if (!used.length) throw new Error(tr(`${name} に中身がありません。`, `${name} is empty.`));
  const first = Math.min(...used.map(p => p.at)),
    last = Math.max(...used.map(p => p.at + p.data.length - 1)),
    entry = call ?? first;
  return {
    kind,
    summary: `${hex4(first)}h〜${hex4(last)}h`,
    call: entry,
    range: [first, last],
    load: async input => {
      const core = input.getCore();
      if (!core) return "off";
      if (!core.builtin) return romLoad(input, parts, run ? entry : null);
      const problem = core.load(parts, run ? entry : null);
      if (!problem) input.clear();
      return problem;
    },
  };
}

/**
 * 系統の名前（知らせる文に使う）。
 * @param {string} family core.js の PackageFamilies の名前。
 */
function familyName(family) {
  return { E200: tr("PC-E200 系", "the PC-E200 series"), G813: "PC-G813", G815: "PC-G815" }[family] ?? tr("PC-G850 系", "the PC-G850 series");
}

/**
 * BASIC の行と機械語の区画（package.js の形）を置き、command を打つ。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {{areaSize: number, area: Uint8Array, basic: Uint8Array}} pkg 置くもの。
 * @param {string | null} command 置いたら打つ命令（RUN や CALL &H…。打たないなら null）。
 * @returns {Promise<string | null>} 置けなかった理由の名前。置けたら null。
 */
async function loadPackage(input, pkg, command) {
  const core = input.getCore();
  if (!core) return "off";
  if (!core.builtin) return romLoadPackage(input, pkg, command);
  const problem = core.loadPackage(pkg);
  if (problem) return problem;
  input.clear();
  if (command) input.paste(`${command}\n`);
  return null;
}

/**
 * 機械語の区画を、0100h から size バイトより小さければ広げる（URL の reserve=。小さくはしない）。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {number} size 区画の大きさ（バイト）。
 * @returns {Promise<string | null>} 広げられなかった理由の名前。足りていたか、広げたら null。
 */
export async function reserveArea(input, size) {
  const core = input.getCore();
  if (!core) return "off";
  return core.builtin ? core.reserve(size) : romReserve(input, size);
}

/**
 * メモリの中身を、インテル HEX にする（1 行 16 バイト。終わりのレコードを付ける）。
 * @param {number} at 初めの番地。
 * @param {Uint8Array} data 中身（at から 64KB の中に入ること）。
 * @returns {string} 行の終わりは CR LF。
 */
export function intelHex(at, data) {
  const h2 = v => v.toString(16).toUpperCase().padStart(2, "0");
  let text = "";
  for (let i = 0; i < data.length; i += 16) {
    const chunk = data.subarray(i, i + 16),
      a = at + i,
      record = [chunk.length, a >> 8, a & 0xff, 0, ...chunk];
    record.push(-record.reduce((x, y) => x + y, 0) & 0xff);
    text += ":" + record.map(h2).join("") + "\r\n";
  }
  return text + ":00000001FF\r\n";
}
