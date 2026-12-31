// SPDX-License-Identifier: GPL-2.0-or-later
// 「プログラムを保存する」の画面（dlgSave）。BASIC（本体の形の .G850 かテキストの .BAS）、メモリの範囲（.BIN か
// .HEX）、機械語の区画と BASIC（.G850。PC 版の「ステータス保存」と同じ形）をファイルにする。
import { areaSize, listText, programBytes } from "../basicfile.js";
import { PackageFamilies, hex4 } from "../core.js";
import { tr } from "../lang.js";
import { intelHex } from "../loader.js";
import { makePackage } from "../package.js";
import { $, chosen, download, onClick } from "./dom.js";
import { fileName, readHex } from "./fields.js";
import { app } from "./machine.js";
import { notify } from "./message.js";

/** SAVE の画面を開いたときに RAM にあった BASIC（本体の形）。なければ null。 */
let saveBasic = null;

onClick("btnSave", () => {
  if (!app.core) return;
  saveBasic = programBytes(app.core);
  const size = areaSize(app.core);
  $("saveBasicNow").textContent = saveBasic
    ? tr(`（いま ${saveBasic.length} バイト）`, ` (${saveBasic.length} bytes now)`)
    : tr("（いまはプログラムがありません）", " (there is no program now)");
  $("savePackageNow").textContent = size
    ? tr(`（区画は 0100h〜${hex4(0xff + size)}h）`, ` (the area is 0100h-${hex4(0xff + size)}h)`)
    : tr("（いまは区画がありません）", " (there is no area now)");
  // 番地の初めの値：最後に読み込んだ BIN・HEX の範囲。なければ、いまの機械語の区画。
  const last = app.lastProgram?.range ?? null,
    range = last ?? (size ? [0x100, 0xff + size] : null);
  $("saveStart").value = range ? hex4(range[0]) : "";
  $("saveEnd").value = range ? hex4(range[1]) : "";
  $("saveFrom").textContent = last
    ? tr(`最後に読み込んだ ${app.lastProgram.name} の範囲です。`, `The range of ${app.lastProgram.name}, loaded last.`)
    : size
      ? tr("いまの機械語の区画です。", "The machine-code area now.")
      : "";
  $("saveName").value = fileName(app.lastProgram?.name.replace(/\.[^.]*$/, ""), "PROGRAM").toUpperCase();
  // 区画も BASIC もなければ、範囲を入れて保存するメモリにする（空の .G850 は読み込めない）。
  const what = saveBasic && !last ? "basic" : "memory";
  for (const radio of document.querySelectorAll("input[name=saveWhat]")) {
    radio.disabled = (radio.value === "basic" && !saveBasic) || (radio.value === "package" && !saveBasic && !size);
    radio.checked = radio.value === what;
  }
  updateSave();
  $("dlgSave").showModal();
});

/** 選んだものに合わせて、使わない欄を選べなくし、拡張子を出し、注意の文を消す。 */
function updateSave() {
  const what = chosen("saveWhat");
  for (const input of $("saveBasicFields").querySelectorAll("input")) input.disabled = what !== "basic";
  for (const input of $("saveMemoryFields").querySelectorAll("input")) input.disabled = what !== "memory";
  $("saveExtension").textContent =
    what === "package" || (what === "basic" && chosen("saveForm") === "tokens")
      ? ".G850"
      : what === "basic"
        ? ".BAS"
        : chosen("saveMemoryForm") === "hex"
          ? ".HEX"
          : ".BIN";
  $("saveMsg").textContent = "";
}

for (const name of ["saveWhat", "saveForm", "saveMemoryForm"])
  for (const radio of document.querySelectorAll(`input[name=${name}]`)) radio.addEventListener("change", updateSave);

/** .g850 に書く、いまの本体の系統の番号。 */
const familyByte = () => PackageFamilies.indexOf(app.core.family);

/**
 * SAVE の画面の選択から、保存するファイルの中身を作る。
 * @returns {{bytes: Uint8Array, lost: number}} lost：テキストにできず「?」にした文字の数。
 * @throws {Error} 番地が読めないとき、範囲が正しくないとき。
 */
function saveContents() {
  const what = chosen("saveWhat");
  if (what === "package") {
    const size = areaSize(app.core);
    return { bytes: makePackage(app.core.dump(0x100, size), saveBasic ?? new Uint8Array(0), familyByte()), lost: 0 };
  }
  if (what === "basic") {
    if (chosen("saveForm") === "tokens") return { bytes: makePackage(new Uint8Array(0), saveBasic, familyByte()), lost: 0 };
    const { text, unknown } = listText(saveBasic, app.core.keywords);
    return { bytes: new TextEncoder().encode(text), lost: unknown };
  }
  const start = readHex($("saveStart").value, 0xffff, tr("始まりの番地", "Start address")),
    end = readHex($("saveEnd").value, 0xffff, tr("終わりの番地", "End address"));
  if (start === null || end === null)
    throw new Error(tr("始まりと終わりの番地を入れてください。", "Enter the start and end addresses."));
  if (end < start)
    throw new Error(tr("終わりの番地が、始まりの番地より前です。", "The end address is before the start address."));
  const data = app.core.dump(start, end - start + 1);
  return { bytes: chosen("saveMemoryForm") === "hex" ? new TextEncoder().encode(intelHex(start, data)) : data, lost: 0 };
}

onClick("saveFile", () => {
  try {
    const { bytes, lost } = saveContents();
    const name = fileName($("saveName").value, "PROGRAM") + $("saveExtension").textContent;
    download(name, bytes);
    $("dlgSave").close();
    if (lost)
      notify(
        tr(
          `${name} を保存しました。テキストにできない ${lost} 文字を「?」にしました。元のまま残すには「本体の形」で保存してください。`,
          `${name} saved. ${lost} characters that text cannot hold became "?". Save in the machine's form to keep them.`,
        ),
        true,
      );
    else notify(tr(`${name} を保存しました（${bytes.length}バイト）。`, `${name} saved (${bytes.length} bytes).`));
  } catch (err) {
    $("saveMsg").textContent = err.message;
  }
});

onClick("saveCancel", () => $("dlgSave").close());
