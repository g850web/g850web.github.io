// SPDX-License-Identifier: GPL-2.0-or-later
// 全画面のボタンと、スマホのホーム画面に作るアイコン。
import { tr } from "../lang.js";
import { $, onClick } from "./dom.js";
import { notify } from "./message.js";

// ---- 全画面 ------------------------------------------------------------------------------------
// iPhone のブラウザはページを全画面にできないので、ホーム画面にアイコンを作る手順を出す
// （そのアイコンから開いているときと、ほかのできないブラウザでは、ボタンを出さない）。
const homeGuide = /iPhone|iPod/.test(navigator.userAgent) && !document.fullscreenEnabled && !navigator.standalone;
$("btnFull").hidden = !document.fullscreenEnabled && !homeGuide;

onClick("btnFull", async () => {
  $("btnFull").blur();
  if (homeGuide) {
    showHomeGuide();
    return;
  }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    notify(tr("全画面にできませんでした。", "Could not switch to full screen."), true);
  }
});

/** 全画面のボタンの説明を、いま全画面かに合わせる。 */
export function updateFullButton() {
  $("btnFull").title = document.fullscreenElement
    ? tr("全画面をやめる", "Leave full screen")
    : tr("全画面にする", "Full screen");
}

// 戻るボタンや Esc で全画面を終えたときも、ここで説明を合わせる。
document.addEventListener("fullscreenchange", updateFullButton);

// ---- ホーム画面のアイコン ----------------------------------------------------------------------
/** ホーム画面にアイコンを作る手順を出す。 */
const showHomeGuide = () => $("dlgHome").showModal();

onClick("homeClose", () => $("dlgHome").close());

/**
 * 「ホーム画面に追加」で使う manifest を付ける。
 * iPhone・iPad では付けない（manifest がなければ、追加したときに開いていた URL で始まるため。
 * 全画面とアイコンの絵と名前は、index.html の apple- の指定で決まる）。
 */
function addManifest() {
  const iPad = /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
  if (iPad || /iPhone|iPod|iPad/.test(navigator.userAgent)) return;
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = tr("manifest.webmanifest", "manifest_en.webmanifest");
  document.head.append(link);
}

addManifest();
