// SPDX-License-Identifier: GPL-2.0-or-later
// 機械語を読み込む画面（dlgLoad）。区画を取るのは、ROM なしなら内蔵の本体のモニタ、ROM ありなら純正のモニタ（romload.js）。
import { hex4, parseHex } from "../builtin/monitor.js";
import { tr } from "../lang.js";
import { romLoad } from "../romload.js";
import { $, onClick } from "./dom.js";
import { app, input } from "./machine.js";
import { notify } from "./message.js";

/** 16 進の番地を読む。 @param {string} text @returns {number | null} 空なら null、16 進でなければ NaN。 */
function address(text) {
  const t = text.trim();
  if (!t) return null;
  return /^[0-9A-Fa-f]{1,4}$/.test(t) ? parseInt(t, 16) : NaN;
}

onClick("btnLoad", () => {
  $("loadMsg").textContent = "";
  $("dlgLoad").showModal();
});

onClick("loadClose", () => $("dlgLoad").close());

onClick("loadGo", async () => {
  const file = $("loadFile").files[0],
    core = app.core,
    say = text => ($("loadMsg").textContent = text);
  if (!core) return;
  if (!file) return say(tr("ファイルを選んでください。", "Choose a file."));
  const at = address($("loadAt").value) ?? 0x100,
    runAt = address($("loadRunAt").value);
  if (Number.isNaN(at) || Number.isNaN(runAt))
    return say(tr("番地は 16 進の 4 桁までで書いてください。", "Write addresses in hexadecimal, up to 4 digits."));
  const bytes = new Uint8Array(await file.arrayBuffer());
  let parts;
  if (/\.(hex|ihx)$/i.test(file.name)) {
    try {
      parts = parseHex(new TextDecoder().decode(bytes));
    } catch (error) {
      return say(tr(`インテル HEX として読めません（${error.message}）。`, `Not a valid Intel HEX file (${error.message}).`));
    }
  } else parts = [{ at, data: bytes }];
  const used = parts.filter(p => p.data.length),
    first = Math.min(...used.map(p => p.at)),
    run = $("loadRun").checked ? (runAt ?? first) : null,
    rom = !core.builtin;
  let problem;
  if (rom) {
    // ROM のモニタに打ち終わるまで、画面を開けたままにしてキーを受けない。
    say(tr("ROM のモニタに打っています…", "Typing into the monitor of the ROM..."));
    $("loadGo").disabled = true;
    problem = await romLoad(input, parts, run).finally(() => ($("loadGo").disabled = false));
    say("");
  } else problem = core.load(parts, run);
  const reasons = {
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
      "BASIC とモニタに入れませんでした（機械語のプログラムが止まらないときなど）。RESET してから読み込んでください。",
      "Could not get into BASIC and the monitor (a machine-code program may not stop). Press RESET and load again.",
    ),
  };
  if (problem) return say(reasons[problem]);
  if (!rom) input.clear();
  $("dlgLoad").close();
  const end = Math.max(...used.map(p => p.at + p.data.length)) - 1;
  notify(
    tr(
      `${file.name} を ${hex4(first)}h〜${hex4(end)}h に読み込みました。`,
      `Loaded ${file.name} at ${hex4(first)}h-${hex4(end)}h.`,
    ),
  );
});
