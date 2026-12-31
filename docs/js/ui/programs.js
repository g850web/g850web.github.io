// SPDX-License-Identifier: GPL-2.0-or-later
// プログラムの読み込みと、もう一度の実行を始める（手順は ../loader.js）。
import { hex4 } from "../core.js";
import { tr } from "../lang.js";
import { planLoad, reason, reserveArea } from "../loader.js";
import { typeCommand } from "../romload.js";
import { MaxProgramBytes, TooLarge } from "../share.js";
import { app, input } from "./machine.js";
import { notify } from "./message.js";
import { resume } from "./toolbar.js";

/**
 * プログラムを読み込む手順を作る（本体にはまだ何もしない）。
 * @param {string} name ファイルの名前。
 * @param {Uint8Array} bytes ファイルの中身。
 * @param {object} options loader.js の planLoad() の options。
 * @returns {ReturnType<typeof planLoad>}
 * @throws {Error} 大きすぎるとき、読み込めないファイルのとき。
 */
export function planProgram(name, bytes, options) {
  if (bytes.length > MaxProgramBytes) throw new TooLarge();
  return planLoad(name, bytes, { ...options, core: app.core });
}

/**
 * 起動や前の読み込みが終わっているか。終わっていなければ知らせる。
 * @returns {boolean}
 */
function ready() {
  if (app.booted && !app.loading) return true;
  notify(tr("前の読み込みが終わってから読み込んでください。", "Wait until the program being loaded is done."), true);
  return false;
}

/**
 * 本体に何かをさせている間、ほかの読み込みを受けない。一時停止していたら再開する。電源を入れたばかりなら、
 * 起動し終わるまで待つ。
 * @param {() => Promise<string | null>} work させること（置けなかった理由の名前を返す）。
 * @returns {Promise<string | null>} work の戻り値。
 */
async function busy(work) {
  app.loading = true;
  resume();
  try {
    // 内蔵の本体は、動き始めた最初の命令で RAM を用意する。ROM はキーを受けるまでに 1.5 秒ほどかかる。
    await input.when(c => c.cycles > (c.builtin ? 0 : c.clockHz * 1.5), 3);
    return await work();
  } finally {
    app.loading = false;
  }
}

/**
 * プログラムを読み込み、options.run なら実行する。読めないファイル、置けなかったときは、知らせるだけで例外は出さない。
 * @param {string} name ファイルの名前。
 * @param {Uint8Array} bytes ファイルの中身。
 * @param {{run?: boolean, at?: number | null, call?: number | null, reserve?: number | null}} options loader.js の
 *   planLoad() の options と、reserve（先に広げておく機械語の区画の大きさ）。
 * @param {string | null} [url=null] ファイルを読んだ URL（共有に使う。なければ null）。
 * @returns {Promise<boolean>} 読み込めたか。
 */
export async function startProgram(name, bytes, options, url = null) {
  if (!ready()) return false;
  let plan;
  try {
    plan = planProgram(name, bytes, options);
  } catch (e) {
    notify(e.message, true);
    return false;
  }
  notify(tr(`${name} を読み込んでいます…`, `Loading ${name}…`), false, true);
  const problem = await busy(async () => {
    const reserved = options.reserve ? await reserveArea(input, options.reserve) : null;
    return reserved ?? (await plan.load(input));
  });
  if (problem) {
    notify(reason(problem), true);
    return false;
  }
  app.lastProgram = { name, bytes, url, options, kind: plan.kind, call: plan.call, range: plan.range ?? null };
  app.lastCall = null; // 前のプログラムで CALL した番地を、「もう一度実行」に残さない
  const unsaved = app.programSession
    ? tr("この画面での変更は、端末に保存しません。", " Changes here are not saved on this device.")
    : "";
  notify(tr(`${name} を読み込みました（${plan.summary}）。`, `Loaded ${name} (${plan.summary}).`) + unsaved);
  return true;
}

/**
 * RAM にあるプログラムを、もう一度実行する（動いていれば止めて）。
 * @param {number | null} call 機械語なら CALL する番地、BASIC なら null（RUN）。
 */
export async function rerun(call) {
  if (!ready()) return;
  const command = call === null ? "RUN" : `CALL &H${hex4(call)}`,
    problem = await busy(() => typeCommand(input, command));
  if (problem) notify(reason(problem), true);
  else {
    if (call !== null) app.lastCall = call;
    notify(tr(`${command} で、もう一度実行します。`, `Running it again with ${command}.`));
  }
}

/**
 * プログラムなしで、機械語の区画だけを広げる（?reserve= だけの URL）。
 * @param {number} size 大きさ（バイト）。
 */
export async function startReserve(size) {
  if (!ready()) return;
  const problem = await busy(() => reserveArea(input, size));
  if (problem) notify(reason(problem), true);
}
