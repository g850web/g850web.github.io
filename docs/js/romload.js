// SPDX-License-Identifier: GPL-2.0-or-later
// ROM を使っているときの機械語の読み込み。純正の機械語モニタにキーで MON・USER・G を打ち、ROM に区画を取らせてから RAM に書く。
import { hex4 } from "./core.js";
import { Codes } from "./keyboard.js";

/** 表示シンボルの RUN と PRO（core.symbols() のビット）。どちらかが点いていれば BASIC、どちらも消えればモニタ。 */
const RunPro = 3;
/** 機械語の区画の終わり＋1 を ROM がしまう番地。 */
const UserEnd = 0x7ffe;

/** @param {import("./core.js").Core} core @param {number} at @returns {number} */
const word = (core, at) => {
  const b = core.dump(at, 2);
  return b[0] | (b[1] << 8);
};

/**
 * 待ち行列を捨て、ON/BRK・CLS・BASIC（core.basicKey）を打って BASIC（RUN か PRO）に戻す（プログラムやエラーの表示も止まる）。
 * RAM がまだ空（機械語の区画の終わりが 0100h より前）なら、ROM は初めての起動の「MEMORY CLEAR O.K.?」を聞いて
 * いるので、先に Y で答える（消して困るものはない。N では RAM が空のままになる）。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @returns {Promise<boolean>} RUN か PRO の表示が点いたら true。3 秒たっても点かなければ false。
 */
function toBasic(input) {
  input.clear();
  if (word(input.getCore(), UserEnd) < 0x100) input.tap(Codes.Y);
  for (const key of ["ON/BRK", "CLS", input.getCore().basicKey]) input.tap(Codes[key]); // PC-E220 は TEXT の位置
  return input.when(c => c.symbols() & RunPro, 3);
}

/**
 * BASIC に戻してから MON でモニタに入り、区画の終わりが high より前なら USER で広げる（足りていれば USER で区画を出すだけ）。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {number} high 区画に入れたい最後の番地。
 * @returns {Promise<"busy" | "memory" | null>} 入れなかった理由（BASIC やモニタに入れない、広げられない）。入れたら null。
 */
async function toMonitor(input, high) {
  if (!(await toBasic(input))) return "busy";
  input.paste("MON\n");
  if (!(await input.when(c => !(c.symbols() & RunPro), 3))) return "busy";
  input.paste(word(input.getCore(), UserEnd) - 1 < high ? `USER${hex4(high)}\n` : "USER\n");
  // 広げられなければ、ROM が MEMORY ERROR を出して区画はそのまま。
  return (await input.when(c => word(c, UserEnd) - 1 >= high, 3)) ? null : "memory";
}

/**
 * 機械語の区画を、0100h から size バイトより小さければ広げる（純正のモニタの USER。小さくはしない）。広げたら BASIC に戻る。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {number} size 区画の大きさ（バイト）。
 * @returns {Promise<"off" | "busy" | "memory" | null>} 広げられなかった理由。足りていたか、広げたら null。
 */
export async function romReserve(input, size) {
  const core = input.getCore(),
    end = 0xff + size;
  if (!core) return "off";
  if (word(core, UserEnd) - 1 >= end) return null;
  const problem = await toMonitor(input, end);
  if (problem) return problem;
  input.tap(Codes[core.basicKey]); // モニタから BASIC の RUN モードへ
  return (await input.when(c => c.symbols() & RunPro, 3)) ? null : "busy";
}

/**
 * 動いているものを止めて BASIC の RUN モードに戻し、命令を打つ（RUN や CALL &H…）。ROM なしの内蔵の本体でも同じに働く。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {string} command 打つ命令（改行なし）。
 * @returns {Promise<"off" | "busy" | null>} 打てなかった理由。打ったら null。
 */
export async function typeCommand(input, command) {
  const core = input.getCore();
  if (!core) return "off";
  if (!(await toBasic(input))) return "busy";
  if (!(core.symbols() & 1)) input.tap(Codes[core.basicKey]); // PRO なら RUN モードへ
  input.tap(Codes.CLS);
  input.paste(`${command}\n`);
  return null;
}

/**
 * ROM の機械語モニタで機械語を読み込む。ON/BRK・CLS・BASIC で BASIC に戻し（プログラムやエラーの表示も止まる）、MON で
 * モニタに入る。区画が足りなければ USER で広げ（ROM がプログラムなどを動かす）、足りていれば USER で区画を出すだけ。
 * そのあと RAM に書き、run があれば G で呼ぶ。キーは待ち行列に入れるので、画面には打ったときと同じに出る。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {{at: number, data: Uint8Array}[]} parts 番地とバイトの並び。
 * @param {number | null} run 呼ぶ番地（呼ばなければ null）。
 * @returns {Promise<"off" | "empty" | "range" | "busy" | "memory" | null>} 置けなかった理由（本体がない、中身がない、
 *   0100h〜7FFFh の外、BASIC やモニタに入れない、入りきらない）。置けたら null。
 */
export async function romLoad(input, parts, run) {
  const core = input.getCore(),
    used = parts.filter(p => p.data.length);
  if (!core) return "off";
  if (!used.length) return "empty";
  const low = Math.min(...used.map(p => p.at)),
    high = Math.max(...used.map(p => p.at + p.data.length - 1));
  if (low < 0x100 || high > 0x7fff) return "range";
  const problem = await toMonitor(input, high);
  if (problem) return problem;
  for (const p of used) core.write(p.at, p.data);
  if (run !== null) input.paste(`G${hex4(run)}\n`);
  return null;
}

/**
 * ROM を使っているとき、.g850（package.js の parsePackage() の結果）を読み込む。ON/BRK・CLS・BASIC で BASIC に戻し、
 * 機械語の区画が保存したときの大きさに足りなければ純正のモニタで USER を打って広げ（ROM がプログラムを後ろへずらす）、
 * BASIC の行があれば今のプログラムと替え（Windows 版の BasicImage.Place と同じく RAM に直接）、区画を 0100h から全部書く。
 * command があれば（RUN や CALL &H…）、BASIC の RUN モードで打つ。足りなければ何も変えない。
 * @param {import("./keyboard.js").KeyInput} input キー入力の待ち行列。
 * @param {{areaSize: number, area: Uint8Array, basic: Uint8Array}} pkg
 * @param {string | null} command 読み込んだら打つ命令（実行しないなら null）。
 * @returns {Promise<"off" | "busy" | "memory" | null>} 置けなかった理由。置けたら null。
 */
export async function romLoadPackage(input, pkg, command) {
  const core = input.getCore();
  if (!core) return "off";
  if (!(await toBasic(input))) return "busy";
  // BASIC の区画：79E1h が指す FFh の次から、79E3h が指す FFh まで。空きは 79FCh（変数の下の端）まで、ROM の作業の分を残す。
  const start = word(core, 0x79e1) + 1,
    end = word(core, 0x79e3),
    bottom = word(core, 0x79fc),
    need = 0xff + pkg.areaSize,
    grow = Math.max(0, need - (word(core, UserEnd) - 1)),
    longer = pkg.basic.length ? pkg.basic.length - (end - start) : 0;
  if (bottom <= end || grow + longer > bottom - end - 1 - 0x100) return "memory";
  if (grow) {
    // 先に区画を広げる（ROM が今のプログラムを後ろへずらす）。広げられなければ、プログラムも替えない。
    const problem = await romReserve(input, pkg.areaSize);
    if (problem) return problem;
  }
  if (pkg.basic.length) {
    const first = word(core, 0x79e1) + 1, // 広げたら、ずれている
      last = first + pkg.basic.length;
    core.write(first, Uint8Array.of(...pkg.basic, 0xff));
    core.write(0x79e3, Uint8Array.of(last & 0xff, last >> 8));
    core.write(0x7f35, Uint8Array.of(0)); // プログラムの状態：CONT や FOR を前のプログラムで続けない
    input.tap(Codes.CLS); // ROM の編集の位置を新しいプログラムに戻す
  }
  if (pkg.areaSize) core.write(0x100, pkg.area); // ROM がずらした前のプログラムを区画に残さない
  if (command) {
    if (!(core.symbols() & 1)) input.tap(Codes[core.basicKey]); // PRO なら RUN モードへ
    input.tap(Codes.CLS);
    input.paste(`${command}\n`);
  }
  return null;
}
