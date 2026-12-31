// SPDX-License-Identifier: GPL-2.0-or-later
// 使う ROM と外観を選ぶ画面（dlgRom）と、選んだ ROM の読み込み。
import { romFamily, suggestedAppearance } from "../core.js";
import { tr } from "../lang.js";
import { Appearances, family } from "../layout.js";
import * as store from "../store.js";
import { $, onClick } from "./dom.js";
import { app, screen } from "./machine.js";
import { layout } from "./view.js";
import { saveState } from "./saving.js";
import { params } from "./urlprogram.js";

/**
 * 使う ROM を用意する。保存した ROM があれば使う。ただし「ROM なしで始める」を選んだとき（romChoice が "builtin"）と、
 * URL に rom=builtin があるときは、ROM を使わない内蔵の本体で動かす。
 * @returns {Promise<{bytes: Uint8Array, name: string} | null>} ROM とファイルの名前。内蔵の本体なら null。
 */
export async function loadRom() {
  if (params.get("rom") === "builtin" || (await store.get("romChoice")) === "builtin") return null;
  const own = await store.get("ownRom");
  return own?.bytes ? { bytes: new Uint8Array(own.bytes), name: own.name } : null;
}

/** 選んだ ROM で開き直す。URL の rom= は取る（残すと内蔵の本体のままになる）。 */
function restartWithRom() {
  const url = new URL(location.href);
  if (!url.searchParams.has("rom")) {
    location.reload();
    return;
  }
  url.searchParams.delete("rom");
  location.replace(url);
}

/**
 * 外観を保存する名前（系統ごと。PC-G850 系は前の版と同じ名前）。
 * @param {string} look layout.js の系統。
 */
const appearanceKey = look => (look === "G850" ? "appearance" : `appearance-${look}`);

/**
 * 本体の系統の外観にし、前に選んだもの（選んでいなければ ROM に合うもの）にする。app.core を作ってから呼ぶ。
 * 系統が変わってケースの絵の形が変わったら、表示を並べ直す。
 * @returns {Promise<void>}
 */
export async function openAppearance() {
  const look = app.core?.look ?? "G850",
    saved = await store.get(appearanceKey(look)),
    model = Appearances[look].includes(saved) ? saved : app.rom ? suggestedAppearance(app.rom.bytes) : "PC-G850V";
  if (screen.setModel(model, look)) layout();
  $("appearance").replaceChildren(...Appearances[look].map(name => new Option(name, name)));
}

/** ROM の画面を出す。 */
export async function showRomWindow() {
  $("romFile").value = $("romMsg").textContent = "";
  const own = await store.get("ownRom");
  $("romNow").textContent = app.rom
    ? tr(
        `いまは ${app.rom.name}（${(app.rom.bytes.length >> 14) * 16}KB）で動いています。`,
        `Running on ${app.rom.name} (${(app.rom.bytes.length >> 14) * 16}KB) now.`,
      )
    : tr("いまは ROM なしで動いています。", "Running without a ROM now.");
  $("romOwnName").textContent = own
    ? tr(
        `保存してある ROM：${own.name}（${own.bytes.byteLength / 1024}KB）`,
        `Saved ROM: ${own.name} (${own.bytes.byteLength / 1024}KB)`,
      )
    : tr("まだ保存していません。", "No ROM is saved yet.");
  $("romUseOwn").disabled = !own || !!app.rom;
  $("romUseBuiltin").disabled = !app.rom;
  $("romForget").disabled = !own;
  $("appearance").value = screen.model;
  $("dlgRom").showModal();
}

onClick("btnRom", showRomWindow);

$("romFile").addEventListener("change", async () => {
  const file = $("romFile").files[0];
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const look = romFamily(bytes);
  if (!look) {
    $("romMsg").textContent = tr(
      "PC-G850 系・PC-E200 系（PC-E200・E220・G801・G802・G811 など）・PC-G813・PC-G815 の ROM ファイルを選んでください（16KB の頁を並べたもの。先頭に 64 バイトの RAM 初期値が付いていてもよい）。",
      "Choose a ROM file of the PC-G850 series, PC-E200 series (PC-E200, E220, G801, G802, G811 ...), PC-G813 or PC-G815: 16KB pages in order, optionally with the 64-byte RAM image in front.",
    );
    return;
  }
  await saveState();
  if (!(await store.set("ownRom", { name: file.name, bytes: bytes.buffer }))) {
    $("romMsg").textContent = tr(
      "ROM をこの端末に保存できませんでした（空きが足りないか、ブラウザが保存を許していません）。",
      "Could not save the ROM on this device (not enough space, or the browser does not allow saving).",
    );
    return;
  }
  await store.set("romChoice", "own");
  // PC-E200 系・G815 の外観は ROM ごとに合うものが違う（E220、G802 など）ので、新しい ROM では選び直しにする。
  if (look !== "G850") await store.remove(appearanceKey(look === "G813" ? "E200" : look));
  restartWithRom();
});

onClick("romUseOwn", async () => {
  await saveState();
  await store.set("romChoice", "own");
  restartWithRom();
});

onClick("romUseBuiltin", async () => {
  await saveState();
  await store.set("romChoice", "builtin");
  restartWithRom();
});

$("appearance").addEventListener("change", () => {
  screen.setModel($("appearance").value);
  store.set(appearanceKey(family), screen.model);
});

onClick("romForget", async () => {
  if (
    !confirm(
      tr("この端末に保存した ROM を消します。よろしいですか？", "This deletes the ROM saved on this device. Go ahead?"),
    )
  )
    return;
  await saveState();
  await store.remove("ownRom");
  await store.set("romChoice", "builtin");
  location.reload();
});

onClick("romClose", () => $("dlgRom").close());
