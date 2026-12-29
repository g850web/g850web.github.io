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
  input.clear();
  for (const key of ["ON/BRK", "CLS", "BASIC"]) input.tap(Codes[key]);
  if (!(await input.when(c => c.symbols() & RunPro, 3))) return "busy";
  input.paste("MON\n");
  if (!(await input.when(c => !(c.symbols() & RunPro), 3))) return "busy";
  input.paste(word(core, UserEnd) - 1 < high ? `USER${hex4(high)}\n` : "USER\n");
  // 広げられなければ、ROM が MEMORY ERROR を出して区画はそのまま。
  if (!(await input.when(c => word(c, UserEnd) - 1 >= high, 3))) return "memory";
  for (const p of used) core.write(p.at, p.data);
  if (run !== null) input.paste(`G${hex4(run)}\n`);
  return null;
}
