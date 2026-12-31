// SPDX-License-Identifier: GPL-2.0-or-later
// 「URL・QR コードで共有」の画面（dlgShare）。X に投稿するところは xwindow.js にある。
import { areaSize, programBytes } from "../basicfile.js";
import { PackageFamilies, hex4 } from "../core.js";
import { tr } from "../lang.js";
import { planLoad } from "../loader.js";
import { makePackage } from "../package.js";
import { drawQr, encodeQr } from "../qr.js";
import { CardLcdWidth, MaxShorten, shareUrl, shorten } from "../share.js";
import { $, chosen, onClick } from "./dom.js";
import { readHex } from "./fields.js";
import { app, screen } from "./machine.js";

/** 共有できるもの（listShareChoices() の戻り値）。 */
let shareChoices = [];
/** updateShare() を呼んだ回数（長いプログラムを圧縮している間に、次の変更が来ることがある）。 */
let shareTurn = 0;

/** いま画面に出しているもの。 */
export const shared = {
  /** 共有する URL。 */
  url: "",
  /** それが短縮 URL か。 */
  short: false,
  /** 「共有」を押したときの液晶の絵（X に投稿する画像に入れる）。 */
  lcd: null,
};

/**
 * 共有できるもの：貼り付けたソース、最後に読み込んだプログラム、RAM にある BASIC のプログラム、このサイトだけ。
 * @param {object | null} pasted 「プログラムを読み込む」の画面に貼り付けたソース（なければ null）。
 * @returns {{id: string, label: string, program: object | null}[]} id は "pasted"・"last"・"ram"・"none"。program は
 *   share.js の shareUrl() に渡すもの（"none" は null）。"none" はいつも最後にある。
 */
function listShareChoices(pasted) {
  const choices = [];
  if (pasted)
    choices.push({
      id: "pasted",
      label: tr(`貼り付けたソース（${pasted.bytes.length}バイト）`, `The pasted source (${pasted.bytes.length} bytes)`),
      program: pasted,
    });
  if (app.lastProgram) {
    const withUrl = app.lastProgram.url ? tr("・ファイルの URL を入れます", ", by the URL of the file") : "";
    choices.push({
      id: "last",
      label: tr(
        `最後に読み込んだプログラム（${app.lastProgram.name}${withUrl}）`,
        `The program loaded last (${app.lastProgram.name}${withUrl})`,
      ),
      program: app.lastProgram,
    });
  }
  // RAM の BASIC は、本体の形のまま .g850 にして入れる（テキストにすると、グラフィックの文字がなくなる）。
  const ram = app.core && programBytes(app.core);
  if (ram)
    choices.push({
      id: "ram",
      label: tr(
        `いま本体の RAM にある BASIC のプログラム（${ram.length}バイト）`,
        `The BASIC program in RAM now (${ram.length} bytes)`,
      ),
      program: { name: "RAM.G850", bytes: makePackage(new Uint8Array(0), ram, PackageFamilies.indexOf(app.core.family)), url: null, options: { run: true } },
    });
  choices.push({
    id: "none",
    label: tr("プログラムなし（このサイトを開くだけ）", "No program (just open this site)"),
    program: null,
  });
  return choices;
}

/**
 * 共有するものを選ぶラジオボタン（first なら選んだ状態で出す）。選ぶと、URL を作り直す。
 * @param {{id: string, label: string, program: object | null}} choice listShareChoices() の要素。
 * @param {boolean} first 選んだ状態にするか。
 * @returns {HTMLLabelElement} ラジオボタンと説明を入れた label。
 */
function shareChoiceRadio(choice, first) {
  const label = document.createElement("label"),
    radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "shareWhat";
  radio.value = choice.id;
  radio.checked = first;
  radio.addEventListener("change", () => {
    $("shareRun").checked = choice.program?.options?.run ?? true;
    shareChosen(choice);
    updateShare();
  });
  label.append(radio, " " + choice.label);
  return label;
}

/**
 * 共有の画面を開く。
 * @param {{name: string, bytes: Uint8Array, url: null, options: {run: boolean, call: null}} | null} [pasted]
 *   貼り付けたソースを共有するときの、そのプログラム。
 */
export function openShare(pasted = null) {
  // 貼り付けただけのソースは、まだ動いていない。いまの画面はそのプログラムのものではないので、絵を付けない
  shared.lcd = !pasted && app.core ? screen.lcdPicture(CardLcdWidth) : null;
  shareChoices = listShareChoices(pasted);
  $("shareWhat").replaceChildren(...shareChoices.map((c, i) => shareChoiceRadio(c, i === 0)));
  const firstOptions = shareChoices[0].program?.options;
  $("shareRun").checked = firstOptions?.run ?? true;
  // 初めは、いまの表示と同じにする（「自動」なら、いま選ばれている全体か 2 段）。
  $("shareView").value = $("viewMode").value === "auto" ? screen.mode : $("viewMode").value;
  // 機械語の区画：いまの大きさを書いておく（広げるかどうかは選ぶ）。
  const size = app.core ? areaSize(app.core) : null;
  $("shareAreaNow").textContent =
    size === null
      ? ""
      : size
        ? tr(
            `いまの機械語の区画：0100h〜${hex4(0xff + size)}h（${size.toString(16).toUpperCase()}h バイト）`,
            `Machine-code area now: 0100h-${hex4(0xff + size)}h (${size.toString(16).toUpperCase()}h bytes)`,
          )
        : tr("いまは機械語の区画がありません。", "There is no machine-code area now.");
  $("shareReserve").checked = firstOptions?.reserve != null;
  const reserveSize = firstOptions?.reserve ?? (size || 0x1000);
  $("shareReserveSize").value = reserveSize.toString(16).toUpperCase();
  shareChosen(shareChoices[0]);
  $("shareMsg").textContent = "";
  $("shareSend").hidden = !navigator.share;
  $("shareXNote").textContent = sharesFiles()
    ? tr(
        "「X で共有」を押したら、出てきた一覧で X を選んでください。",
        'After "Share on X", choose X in the list that appears.',
      )
    : "";
  $("dlgShare").showModal();
  updateShare();
}

onClick("btnShare", () => openShare());

/**
 * 共有するものを選んだとき：CALL する番地の欄（機械語を呼ぶもののときだけ）を用意する。
 * @param {{id: string, program: object | null} | undefined} choice 選んだもの。
 */
function shareChosen(choice) {
  const program = choice?.program;
  let plan = null;
  try {
    plan = program && planLoad(program.name, program.bytes, { ...program.options, call: null, core: app.core });
  } catch {}
  const machine = plan?.call != null;
  $("shareCall").disabled = !machine;
  if (!machine) {
    $("shareCall").value = "";
    $("shareCall").placeholder = tr("機械語のときだけ", "Machine code only");
    $("shareCallNote").textContent = "";
    return;
  }
  // 空欄なら自動（BIN は置く番地、HEX はいちばん前の番地、.g850 は 0100h）。
  $("shareCall").value = program.options?.call != null ? hex4(program.options.call) : "";
  $("shareCall").placeholder = tr(`自動（${hex4(plan.call)}）`, `Auto (${hex4(plan.call)})`);
  $("shareCallNote").textContent = tr(`読み込むもの：${plan.summary}`, `It loads: ${plan.summary}`);
}

/** 共有する URL を使うボタン。 */
const ShareButtons = ["shareCopy", "shareShort", "shareX", "shareSend"];

/**
 * 共有のダイアログの選択と欄から、共有する URL を作り直して出す。欄の値が読めないときは、その文を出して URL は変えない。
 * @returns {Promise<void>}
 */
async function updateShare() {
  const turn = ++shareTurn;
  const what = chosen("shareWhat"),
    choice = shareChoices.find(c => c.id === what);
  const run = $("shareRun").checked;
  $("shareRun").disabled = !choice?.program;
  $("shareReserveSize").disabled = !$("shareReserve").checked;
  let url;
  try {
    const call = $("shareCall").disabled
      ? null
      : readHex($("shareCall").value, 0xffff, tr("実行する番地", "Run address"));
    const reserve = $("shareReserve").checked
      ? (readHex($("shareReserveSize").value, 0x7700, tr("機械語の区画の大きさ", "Size of the machine-code area")) ??
        0)
      : null;
    const program = choice?.program ? { ...choice.program, options: { ...choice.program.options, run, call } } : null;
    const base = new URL(".", location.href).href;
    url = await shareUrl(base, program, { view: $("shareView").value, reserve });
    if (turn !== shareTurn) return;
    $("shareMsg").textContent = "";
  } catch (e) {
    if (turn !== shareTurn) return;
    $("shareMsg").textContent = e.message;
    for (const button of ShareButtons) $(button).disabled = true; // 前の URL を渡さない
    return;
  }
  for (const button of ShareButtons) $(button).disabled = false;
  showShare(url, false);
}

/**
 * URL の QR コードを作る。誤り訂正 M で、入らなければ L にする。
 * @param {string} url QR コードにする URL。
 * @returns {object | null} encodeQr() の戻り値。L でも入らなければ null。
 */
export function urlQr(url) {
  const bytes = new TextEncoder().encode(url);
  return encodeQr(bytes, "M") ?? encodeQr(bytes, "L");
}

/**
 * 共有する URL を出し、QR コードを描く。QR コードに入らなければ隠し、短くできる長さなら短縮 URL を勧める。
 * @param {string} url 出す URL。
 * @param {boolean} short 短縮 URL か（true なら「短縮 URL を作る」を押せなくする）。
 */
export function showShare(url, short) {
  shared.url = url;
  shared.short = short;
  $("shareUrl").value = url;
  $("shareInfo").textContent =
    tr(`${url.length}文字`, `${url.length} characters`) + (short ? tr("（短縮 URL）", " (short URL)") : "");
  $("shareShort").disabled = short || url.length > MaxShorten;
  const qr = urlQr(url);
  const canvas = $("shareQr");
  if (qr) {
    drawQr(canvas, qr, 520);
    canvas.hidden = false;
    $("shareQrNote").textContent =
      qr.size > 77
        ? tr("読み取れないときは、短縮 URL を作ってください。", "If it does not scan, make a short URL.")
        : "";
  } else {
    canvas.hidden = true;
    $("shareQrNote").textContent =
      url.length > MaxShorten
        ? tr("長すぎて、QR コードにも短縮 URL にもできません。", "Too long for a QR code and for a short URL.")
        : tr(
            "長すぎるので、QR コードにするには短縮 URL を作ってください。",
            "Too long for a QR code. Make a short URL first.",
          );
  }
}

$("shareRun").addEventListener("change", updateShare);
$("shareReserve").addEventListener("change", updateShare);
for (const id of ["shareCall", "shareReserveSize"]) $(id).addEventListener("input", updateShare);
$("shareView").addEventListener("change", updateShare);

onClick("shareCopy", async () => {
  try {
    await navigator.clipboard.writeText(shared.url);
    $("shareMsg").textContent = tr("コピーしました。", "Copied.");
  } catch {
    $("shareUrl").select();
    $("shareMsg").textContent = tr(
      "コピーできませんでした。上の URL を選んでコピーしてください。",
      "Could not copy. Select the URL above and copy it.",
    );
  }
});

onClick("shareShort", async () => {
  $("shareMsg").textContent = tr("is.gd で短くしています…", "Shortening with is.gd…");
  const long = shared.url;
  try {
    const s = await shorten(long);
    if (shared.url !== long) return; // 待っている間に、共有するものが変わった
    showShare(s, true);
    $("shareMsg").textContent = tr("短縮 URL を作りました。", "The short URL is ready.");
  } catch (err) {
    $("shareMsg").textContent = err.message;
  }
});

/**
 * 画像を共有メニュー（スマホ）に渡せるか。PC では、共有メニューに X が出ないことが多いので使わない。
 * @returns {boolean} 渡せるなら true。
 */
export function sharesFiles() {
  const sample = new File([""], "qr.png", { type: "image/png" });
  return matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [sample] });
}

onClick("shareSend", async () => {
  try {
    await navigator.share({
      title: tr("PC-G850 Web エミュレータ PokeComG850Web", "PC-G850 Web Emulator PokeComG850Web"),
      url: shared.url,
    });
  } catch {}
});

onClick("shareClose", () => $("dlgShare").close());
