// SPDX-License-Identifier: GPL-2.0-or-later
// この端末（ブラウザ）への保存：本体の状態（RAM の中身など）。
//
// 本体の状態は { bytes, mark, at } で、ROM ごとに保存する。同じ本体をいくつかのタブで開けるので、
// 最後に使ったタブだけが保存する。タブを前に出したときは、次の順に引き継ぐ：
//   1. announce()  「使い始めた」と知らせる
//   2. 使っていたタブが、状態を保存して「保存した」と答え、それからは保存しない（superseded）
//   3. takeOver()  保存してあるものの印（mark）が、このタブの知っているものと違えば、読み直す
import { tr } from "../lang.js";
import * as store from "../store.js";
import { app, input, sound } from "./machine.js";
import { notify } from "./message.js";

// ---- このタブの状態 ----------------------------------------------------------------------------
/** このタブの印の始まり。 */
const tabId = Math.random().toString(36).slice(2);

/** 保存してよいか。戻し終える前や、読めなかったときに保存すると、残っている状態を消してしまう。 */
let stateReady = false;

/** 最後に保存したか戻したときの、本体のサイクル数と、状態の印。 */
let savedCycles = null,
  stateMark = null;

/** このタブで保存した回数（印に使う）と、保存できないことをもう知らせたか。 */
let saveCount = 0,
  saveFailed = false;

/** ほかのタブが使い始めたか（このタブに戻るまで保存しない）。戻って確かめている間か。 */
let superseded = false,
  checking = false;

// ---- タブの間の知らせ --------------------------------------------------------------------------
// { taking: 本体 } は使い始めたこと、{ saved: 本体 } は、それを受けて状態を保存し終えたこと。
const tabs = globalThis.BroadcastChannel ? new BroadcastChannel("pc-g850-web") : null;
tabs?.addEventListener("message", async e => {
  if (!app.booted || !app.core || app.programSession || superseded || document.hasFocus() || e.data.taking !== stateKey())
    return;
  await saveState();
  superseded = true;
  tabs.postMessage({ saved: stateKey() });
});

/**
 * このタブを使い始めたことを知らせ、使っていたタブが状態を保存し終えるのを待つ（ほかにタブがなければ、答えは来ない）。
 * @returns {Promise<void>} 答えが来たか、0.4 秒たったら終わる。
 */
function announce() {
  if (!tabs) return Promise.resolve();
  return new Promise(done => {
    const answered = e => {
      if (e.data.saved !== stateKey()) return;
      tabs.removeEventListener("message", answered);
      done();
    };
    tabs.addEventListener("message", answered);
    setTimeout(() => {
      tabs.removeEventListener("message", answered);
      done();
    }, 400);
    tabs.postMessage({ taking: stateKey() });
  });
}

// ---- 本体の状態 --------------------------------------------------------------------------------
/**
 * 状態を保存する名前（ROM の名札で分ける）。app.rom ができてから呼ぶ。
 * @returns {string} "state:<romTag>"。内蔵の本体なら "state:builtin"。
 */
function stateKey() {
  return `state:${app.rom ? store.romTag(app.rom.bytes) : "builtin"}`;
}

/**
 * いまの状態をこの端末に保存する。起動が終わっていない、本体がない、URL のプログラムで開いた、ほかのタブが使っている、
 * 前に保存してから本体が動いていない、状態を保存できないときは何もしない。
 * 10 秒ごと、ページから離れたとき・閉じるとき、ROM を切り替える前に呼ぶ。
 * @returns {Promise<void>}
 */
export async function saveState() {
  if (!stateReady || superseded || checking || app.programSession || !app.core || app.core.cycles === savedCycles) return;
  const bytes = app.core.snapshot();
  if (!bytes) return;
  const before = stateMark,
    mark = `${tabId}:${++saveCount}`;
  stateMark = mark;
  savedCycles = app.core.cycles;
  if (await store.setAll([[stateKey(), { bytes, mark, at: Date.now() }]])) return;
  if (stateMark === mark) stateMark = before;
  savedCycles = null;
  if (!saveFailed)
    notify(
      tr(
        "RAM の中身をこの端末に保存できません（空きが足りないか、ブラウザが保存を許していません）。",
        "Could not keep the RAM on this device (not enough space, or the browser does not allow saving).",
      ),
      true,
    );
  saveFailed = true;
}

/**
 * 保存してあった状態に戻す（起動のとき）。
 * @returns {Promise<string>} 知らせる文（何も戻さなければ ""）。
 * @throws {Error} 保存したものを読めないとき。
 */
async function restoreState() {
  const saved = await store.read(stateKey());
  if (!saved) return "";
  const bytes = new Uint8Array(saved.bytes ?? saved);
  if (!app.core.restore(bytes))
    return tr(
      "保存してあった RAM の中身を戻せなかったので、初めから始めます。",
      "Could not bring back the RAM kept on this device, so the machine starts afresh.",
    );
  savedCycles = app.core.cycles;
  stateMark = saved.mark ?? null;
  return tr("前回の続きから始めます。", "Continuing from where you left off.");
}

/**
 * 動かしている本体を、ほかのタブが保存した状態に切り替える。
 * @param {object} saved 保存してあった状態。
 * @returns {boolean} 切り替えたら true。読めない状態なら、上書きしないようにこのタブの保存をやめて false。
 */
function switchTo(saved) {
  input.clear();
  if (!app.core.restore(new Uint8Array(saved.bytes ?? saved))) {
    stateReady = false; // 新しい版のページが保存したものなど
    notify(
      tr(
        "ほかのタブで保存した続きを読めません。このページを再読み込みしてください。",
        "Cannot read what another tab saved. Reload this page.",
      ),
      true,
    );
    return false;
  }
  savedCycles = app.core.cycles;
  stateMark = saved.mark ?? null;
  sound.flush();
  notify(
    tr("ほかのタブで使っていた本体の続きに切り替えました。", "Switched to the machine as you left it in another tab."),
  );
  return true;
}

/**
 * このタブを使い始めたとき（前に出したとき）：ほかのタブで進めた続きがあれば、それに切り替える。
 * @returns {Promise<void>}
 */
async function takeOver() {
  if (!stateReady || checking || app.programSession || !app.core) return;
  checking = true; // 確かめ終わるまで、このタブの古い状態で上書きしない
  try {
    await announce();
    const saved = await store.read(stateKey());
    if (saved && (saved.mark ?? null) !== stateMark && !switchTo(saved)) return;
    superseded = false;
  } catch (e) {
    console.warn(e);
  } finally {
    checking = false;
  }
}

/**
 * 保存してある本体の状態を消す（本体を初期化したとき）。URL のプログラムで開いたときは、保存したものに触らない。
 * @returns {Promise<void>}
 */
export async function forgetState() {
  if (!app.core || app.programSession) return;
  await store.setAll([[stateKey(), undefined]]);
  savedCycles = stateMark = null;
  stateReady = true;
}

// ---- 始まりと終わり ----------------------------------------------------------------------------
/**
 * この端末に残してある本体の状態を読み、前回の続きにする（起動のとき）。本体がなければ何もしない。
 * 状態を読めなければ知らせ、残っているものを消さないように、この画面では保存しない。
 * @param {boolean} quiet 続きから始めることを知らせないか（もっと大事なことを知らせているとき）。
 * @returns {Promise<void>}
 */
export async function openSaved(quiet) {
  // 使い始めるなら、ほかのタブが保存し終えてから読む。後ろで開いたのなら、前に出すまで保存しない
  superseded = !document.hasFocus();
  if (!app.core) return;
  if (!superseded) await announce();
  try {
    const message = await restoreState();
    if (message && !quiet) notify(message);
    stateReady = true;
  } catch (e) {
    console.warn(e);
    notify(
      tr(
        "この端末に保存した RAM の中身を読めませんでした。残っているものを消さないように、この画面での変更は保存しません。",
        "Could not read the RAM kept on this device. To leave it untouched, changes on this page will not be saved.",
      ),
      true,
    );
  }
}

/**
 * 本体を動かし始めたら呼ぶ：10 秒ごとに状態を保存する。
 * @returns {Promise<void>}
 */
export async function startSaving() {
  setInterval(saveState, 10000);
  if (superseded && document.hasFocus()) await takeOver(); // 起動している間に、前に出した
}

// 使うのをやめたかもしれないときに保存し、また使い始めたときに読み直す。
window.addEventListener("blur", () => saveState()); // ほかのウィンドウで続きを使うかもしれない
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveState();
  else takeOver();
});
window.addEventListener("focus", takeOver);

// focus が来ないまま使い始めたとき
for (const touched of ["pointerdown", "keydown"])
  window.addEventListener(touched, () => superseded && takeOver(), true);

window.addEventListener("pageshow", e => {
  if (e.persisted) takeOver(); // 「戻る」で、閉じたときのまま出てきた
});

// 再読み込みや移動では、pagehide で始めた保存は終わらないことがある。移る前に来る beforeunload でも保存する。
for (const leaving of ["beforeunload", "pagehide"]) window.addEventListener(leaving, () => saveState());
