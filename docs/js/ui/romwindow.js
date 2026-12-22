// SPDX-License-Identifier: GPL-2.0-or-later
// 使う ROM と外観を選ぶ画面（dlgRom）と、選んだ ROM の読み込み。
import { isG850Rom } from "../core.js";
import { tr } from "../lang.js";
import * as store from "../store.js";
import { $, onClick } from "./dom.js";
import { Appearances, app, screen } from "./machine.js";
import { saveState } from "./saving.js";

/**
 * 保存した ROM を読む。
 * @returns {Promise<{bytes: Uint8Array, name: string} | null>} ROM とファイルの名前。保存していなければ null。
 */
export async function loadRom() {
  const own = await store.get("ownRom");
  return own?.bytes ? { bytes: new Uint8Array(own.bytes), name: own.name } : null;
}

/**
 * 外観を、前に選んだものにする（選んでいなければ PC-G850V）。
 * @returns {Promise<void>}
 */
export async function openAppearance() {
  const saved = await store.get("appearance");
  screen.setModel(Appearances.includes(saved) ? saved : "PC-G850V");
}

/** ROM の画面を出す。 */
export function showRomWindow() {
  $("romFile").value = $("romMsg").textContent = "";
  $("romNow").textContent = app.rom
    ? tr(
        `いまは ${app.rom.name}（${(app.rom.bytes.length >> 14) * 16}KB）で動いています。`,
        `Running on ${app.rom.name} (${(app.rom.bytes.length >> 14) * 16}KB) now.`,
      )
    : tr("まだ ROM を選んでいません。", "No ROM is chosen yet.");
  $("romForget").disabled = !app.rom;
  $("appearance").value = screen.model;
  $("dlgRom").showModal();
}

onClick("btnRom", showRomWindow);

$("romFile").addEventListener("change", async () => {
  const file = $("romFile").files[0];
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isG850Rom(bytes)) {
    $("romMsg").textContent = tr(
      "PC-G850 系（PC-G850・G850S・G850V・G850VS）の ROM ファイルを選んでください（16KB の頁を並べたもの。先頭に 64 バイトの RAM 初期値が付いていてもよい）。",
      "Choose a ROM file of the PC-G850 series (PC-G850, G850S, G850V, G850VS): 16KB pages in order, optionally with the 64-byte RAM image in front.",
    );
    return;
  }
  await saveState();
  await store.set("ownRom", { name: file.name, bytes: bytes.buffer });
  if ((await store.get("ownRom"))?.name !== file.name) {
    $("romMsg").textContent = tr(
      "ROM をこの端末に保存できませんでした（空きが足りないか、ブラウザが保存を許していません）。",
      "Could not save the ROM on this device (not enough space, or the browser does not allow saving).",
    );
    return;
  }
  location.reload();
});

$("appearance").addEventListener("change", () => {
  screen.setModel($("appearance").value);
  store.set("appearance", screen.model);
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
  location.reload();
});

onClick("romClose", () => $("dlgRom").close());
