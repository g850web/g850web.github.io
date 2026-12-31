// SPDX-License-Identifier: GPL-2.0-or-later
// 「プログラムを読み込む」の画面（dlgProgram）と、ページに落としたファイルの読み込み。手順は programs.js と ../loader.js。
import { areaSize, programBytes } from "../basicfile.js";
import { hex4 } from "../core.js";
import { tr } from "../lang.js";
import { MaxProgramBytes, TooLarge } from "../share.js";
import { $, onClick } from "./dom.js";
import { readHex } from "./fields.js";
import { app } from "./machine.js";
import { notify } from "./message.js";
import { rerun, startProgram } from "./programs.js";
import { openShare } from "./sharewindow.js";
import { fetchProgram } from "./urlprogram.js";

onClick("btnProgram", () => {
  $("progFile").value = $("progUrl").value = "";
  $("progMsg").textContent = "";
  showAgain();
  $("dlgProgram").showModal();
});

// ---- もう一度実行 ------------------------------------------------------------------------------
/**
 * その番地に何か入っているか（使っていない RAM は、同じ値が続く）。
 * @param {number} address 番地。
 * @returns {boolean}
 */
const written = address => new Set(app.core.dump(address, Math.min(16, 0x8000 - address))).size > 1;

/**
 * 「もう一度実行」を、いま RAM にあるものに合わせる（何もなければ出さない）。CALL する番地の初めの値は、最後に
 * CALL した番地、最後に読み込んだ機械語の番地、機械語の区画の先頭（0100h。何か入っていれば）の順に決める。
 */
function showAgain() {
  const { core } = app,
    basic = !!core && !!programBytes(core),
    call =
      core && (app.lastCall ?? app.lastProgram?.call ?? (areaSize(core) && written(0x100) ? 0x100 : null));
  $("progAgain").hidden = !basic && call == null;
  $("againBasic").disabled = !basic;
  $("againAddress").value = call == null ? "" : hex4(call);
  $("againMsg").textContent = "";
}

onClick("againBasic", () => {
  $("dlgProgram").close();
  rerun(null);
});

onClick("againCall", () => {
  try {
    const call = readHex($("againAddress").value, 0xffff, tr("CALL する番地", "CALL address"));
    if (call === null) throw new Error(tr("CALL する番地を入れてください。", "Enter the CALL address."));
    if (call >= 0x8000 || !written(call))
      throw new Error(tr(`${hex4(call)} に機械語のプログラムがありません。`, `There is no program at ${hex4(call)}.`));
    $("dlgProgram").close();
    rerun(call);
  } catch (err) {
    $("againMsg").textContent = err.message;
  }
});

// Enter で「読み込む」が押されないようにする。
$("againAddress").addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  $("againCall").click();
});

// ---- 読み込む ----------------------------------------------------------------------------------

/**
 * 選んだか落としたファイルを読んで、読み込みを始める。大きすぎるか、読めない（フォルダなど）ときは、知らせる。
 * @param {File} file ファイル。
 * @param {object} options programs.js の startProgram() の options。
 * @returns {Promise<void>}
 */
async function startFile(file, options) {
  let bytes;
  try {
    if (file.size > MaxProgramBytes) throw new TooLarge();
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (err) {
    notify(
      err instanceof TooLarge ? err.message : tr(`${file.name} を読めません。`, `Could not read ${file.name}.`),
      true,
    );
    return;
  }
  startProgram(file.name, bytes, options);
}

onClick("progLoad", async () => {
  const file = $("progFile").files[0],
    url = $("progUrl").value.trim(),
    source = $("progSource").value;
  let options;
  try {
    options = {
      run: $("progRun").checked,
      at: readHex($("progAt").value, 0x7fff, tr("BIN を置く番地", "BIN address")),
      call: readHex($("progCall").value, 0xffff, tr("実行する番地", "Run address")),
    };
  } catch (err) {
    $("progMsg").textContent = err.message;
    return;
  }
  if (!file && !url && !source.trim()) {
    $("progMsg").textContent = tr("ファイル・URL・ソースのどれかを入れてください。", "Choose a file, a URL or source.");
    return;
  }
  $("dlgProgram").close();
  if (file) startFile(file, options);
  else if (url) {
    try {
      const p = await fetchProgram(url);
      startProgram(p.name, p.bytes, options, p.url);
    } catch (err) {
      notify(err.message, true);
    }
  } else startProgram("PASTE.BAS", new TextEncoder().encode(source), options);
});

// 貼り付けたソースの URL と QR コードは、共有の画面で作る（閉じると、この画面に戻る）。
onClick("progLink", () => {
  const source = $("progSource").value.trim().replace(/\r\n?/g, "\n");
  $("progMsg").textContent = source
    ? ""
    : tr("上の欄に BASIC のソースを書いてから押してください。", "Put BASIC source in the box first.");
  if (!source) return;
  const options = { run: $("progRun").checked, at: null, call: null };
  openShare({ name: "PASTE.BAS", bytes: new TextEncoder().encode(source), url: null, options });
});

onClick("progCancel", () => $("dlgProgram").close());

// ---- ファイルを落とす --------------------------------------------------------------------------
// ファイルを落としても読み込める（そのまま実行する。RAM に BASIC があれば先に聞く）。ダイアログのファイルの欄に
// 落としたときは、その欄に入る。

/**
 * ファイルの欄に落とそうとしているか。
 * @param {DragEvent} e
 * @returns {boolean}
 */
const overFileField = e => e.target instanceof Element && !!e.target.closest("input[type=file]:enabled");

document.addEventListener("dragover", e => {
  if (!overFileField(e)) e.preventDefault();
});

document.addEventListener("drop", e => {
  if (overFileField(e)) return;
  e.preventDefault();
  if (document.querySelector("dialog[open]")) return;
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  // うっかり落としたファイルで、RAM の BASIC を黙って替えない。
  if (
    app.core &&
    programBytes(app.core) &&
    !confirm(
      tr(
        `${file.name} を読み込みます。RAM の BASIC のプログラムが替わることがあります。よろしいですか？`,
        `Load ${file.name}? It may replace the BASIC program in RAM.`,
      ),
    )
  )
    return;
  startFile(file, { run: true, at: null, call: null });
});
