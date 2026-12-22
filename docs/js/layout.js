// SPDX-License-Identifier: GPL-2.0-or-later
// PC-G850 系のケース：色、液晶や枠の位置、キーの並び、表示シンボルの位置（Windows 版の PocketLayout.cs・LcdGlass.cs と同じ。
// PC-G850V の写真（幅 1200）の画素で測ったもの）。描き方は casedraw.js にある。座標はケースの絵の単位（幅 800、高さ 400）。

// ---- 色 ----------------------------------------------------------------------------------------
/**
 * 色を作る。
 * @param {number} r 赤（0〜255）。
 * @param {number} g 緑（0〜255）。
 * @param {number} b 青（0〜255）。
 * @param {number} [a=1] 不透明度（0〜1）。
 * @returns {{r: number, g: number, b: number, a: number}}
 */
export const rgb = (r, g, b, a = 1) => ({ r, g, b, a });

/**
 * 色を canvas の fillStyle などに渡す文字列にする。
 * @param {{r: number, g: number, b: number, a?: number}} c 色。
 * @returns {string} "rgb(r,g,b)" か "rgba(r,g,b,a)"。
 */
export const css = c =>
  c.a === undefined || c.a === 1 ? `rgb(${c.r},${c.g},${c.b})` : `rgba(${c.r},${c.g},${c.b},${c.a})`;

/**
 * 色 a から b へ t だけ寄せた色（a の不透明度のまま）。
 * @param {{r: number, g: number, b: number, a?: number}} a 元の色。
 * @param {{r: number, g: number, b: number}} b 寄せる先の色。
 * @param {number} t 0〜1。
 * @returns {{r: number, g: number, b: number, a: number}}
 */
export const mix = (a, b, t) =>
  rgb(
    Math.round(a.r + (b.r - a.r) * t),
    Math.round(a.g + (b.g - a.g) * t),
    Math.round(a.b + (b.b - a.b) * t),
    a.a ?? 1,
  );

export const White = rgb(255, 255, 255),
  Black = rgb(0, 0, 0),
  Print = rgb(236, 236, 232); // ケースの白い印字

/**
 * 外観ごとの色：本体の上・下、液晶のまわりのパネル、右端の部品。G850・G850S は灰色に黒いパネル、V・VS は紺（写真から取った色）。
 * @param {string} model "PC-G850"・"PC-G850S"・"PC-G850V"・"PC-G850VS"。
 * @returns {{top: object, bottom: object, panel: object, end: object}}
 */
export function bodyColors(model) {
  const [top, bottom, panel, end] = {
    "PC-G850": [rgb(112, 114, 110), rgb(84, 86, 83), rgb(16, 16, 16), rgb(92, 94, 91)],
    "PC-G850S": [rgb(116, 118, 114), rgb(88, 90, 87), rgb(18, 18, 18), rgb(96, 98, 95)],
    "PC-G850VS": [rgb(50, 54, 74), rgb(34, 37, 52), rgb(40, 41, 48), rgb(38, 41, 56)],
  }[model] ?? [rgb(58, 63, 88), rgb(40, 44, 64), rgb(52, 54, 62), rgb(44, 48, 66)];
  return { top, bottom, panel, end };
}

/** 液晶のガラスの上端と下端の色（縦のグラデーション）。 */
export const GlassTop = rgb(198, 216, 184),
  GlassBottom = rgb(176, 198, 166);

export const Ink = rgb(38, 46, 40), // 点いているドットと表示シンボルの色
  Ghost = rgb(160, 172, 145), // 消えている表示シンボルの色
  Glass = rgb(188, 208, 176); // 塗った四角に抜いた文字（BATT・M）の色

// ---- 位置 --------------------------------------------------------------------------------------
// 写真の画素から絵の単位へ：PC-G850V の写真の 0.77 倍、本体の角を原点の近くに置く。
const K = 0.77,
  OX = 84,
  OY = 40;
/**
 * 写真の x（画素）を絵の単位にする。
 * @param {number} px 写真の x。
 * @returns {number}
 */
export const X = px => (px - OX) * K;
/**
 * 写真の y（画素）を絵の単位にする。
 * @param {number} py 写真の y。
 * @returns {number}
 */
export const Y = py => (py - OY) * K;
/**
 * 写真の長さ（画素）を絵の単位にする。
 * @param {number} pixels 長さ。
 * @returns {number}
 */
export const L = pixels => pixels * K;
/**
 * 写真の範囲（画素）を絵の単位の範囲にする。
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export const P = (x, y, w, h) => ({ x: X(x), y: Y(y), w: w * K, h: h * K });

/** 絵の幅と高さ。 */
export const CanvasWidth = 800,
  CanvasHeight = 400;
/** 本体の外形（左の出っ張りと右端の部品を含む）。 */
export const Body = P(87, 43, 1031, 514);
/** 液晶のまわりのパネル（ロゴと型番、行の目印、桁の目盛りを含む）。 */
export const Panel = P(102, 86, 625, 232);
/** 液晶のガラス（表示シンボルを含む）。 */
export const LcdRegion = P(155, 139, 527, 155);
/** 液晶の 144×48 ドットが並ぶ範囲。 */
export const DotRegion = P(210.3, 148, 407, 137);

// ---- 表示シンボル --------------------------------------------------------------------------------
// PC-G850VS のガラスの接写（画素。ガラスは 155,495〜1490,905）で測り、LcdRegion に同じ割合で置く（LcdGlass.cs）。
// [名前, 左端, 右端, 段の中心, 点灯のビット（Core.symbols()）, 塗った四角に抜いた文字か]
const Measured = [
  ["RUN", 1338, 1385, 541, 0, false],
  ["PRO", 1388, 1445, 541, 1, false],
  ["TEXT", 1340, 1408, 577, 2, false],
  ["CASL", 1342, 1408, 612, 3, false],
  ["STAT", 1342, 1405, 647, 4, false],
  ["2ndF", 1343, 1412, 683, 5, false],
  ["M", 1426, 1446, 683, 9, true],
  ["CAPS", 1345, 1418, 717, 6, false],
  ["カナ", 1345, 1405, 752, 7, false],
  ["小", 1410, 1440, 752, 8, false],
  ["DE", 1345, 1378, 788, 10, false],
  ["G", 1380, 1402, 788, 11, false],
  ["RAD", 1404, 1455, 788, 12, false],
  ["CONST", 1348, 1420, 823, 13, false],
  ["PRINT", 1348, 1430, 858, 14, false],
  ["BUSY", 188, 258, 852, 15, false],
  ["BATT", 192, 268, 885, 16, true],
];
/** 表示シンボルの大文字の高さ（絵の単位）。 */
export const LegendCap = LcdRegion.h * 0.05;
/**
 * 表示シンボルの一覧：name 名前、left・right インクの左右の端、middle 段の中心（絵の単位）、bit 点灯のビット、
 * boxed 塗った四角に抜いた文字か。
 * @type {{name: string, left: number, right: number, middle: number, bit: number, boxed: boolean}[]}
 */
export const Legends = Measured.map(([name, left, right, middle, bit, boxed]) => {
  const x = px => LcdRegion.x + ((px - 155) / 1335) * LcdRegion.w;
  return {
    name,
    left: x(left),
    right: x(right),
    middle: LcdRegion.y + ((middle - 495) / 410) * LcdRegion.h,
    bit,
    boxed,
  };
});

// ---- キー ---------------------------------------------------------------------------------------
// style 0 ふつう、1 BASIC、2 橙（2ndF・SHIFT）、3 TEXT、4 ↵、5 CLS、6 テンキー、7 RESET 穴、8 SPACE、9 カーソル
export const Style = {
  Plain: 0,
  Basic: 1,
  Orange: 2,
  Text: 3,
  Enter: 4,
  Cls: 5,
  Number: 6,
  Reset: 7,
  Space: 8,
  Cursor: 9,
};

/**
 * PC-G850 系のキーの並び（位置、大きさ、印字、色の種類）を作る。位置は PC-G850V の写真で測った値。
 * @returns {{id: string, label: string, x: number, y: number, w: number, h: number, shift: string, style: number,
 *   lower: string}[]} キーごとに、id：キーの名前（keyboard.js の Names の名前、RESET はリセットボタン）、label：上面の文字、
 *   x・y・w・h：上面の範囲（絵の単位）、shift：キーの上の金色の印字、style：Style の値、lower：キーの上の白い印字。
 */
export function keysG850() {
  const keys = [];
  const add = (id, label, x, y, w, h, shift = "", style = 0, lower = "") =>
    keys.push({ id, label, ...P(x, y, w, h), shift, style, lower });
  // 液晶の右：6列×4段
  const sx = [751, 804, 856, 908, 961, 1014],
    sy = [120, 171, 219, 266],
    sw = 37,
    sh = 24;
  add("BASIC", "BASIC", sx[0], sy[0], sw, sh, "ASMBL", Style.Basic);
  add("TEXT", "TEXT", sx[1], sy[0], sw, sh, "C", Style.Text);
  add("CONST", "CONST", sx[2], sy[0], sw, sh);
  add("ANS", "ANS", sx[3], sy[0], sw, sh, "コントラスト");
  add("OFF", "OFF", sx[4], sy[0], sw, sh);
  add("ON/BRK", "ON", sx[5], sy[0], sw, sh, "", 0, "BREAK");
  const ids = [
    ["2ndF", "SIN", "COS", "TAN", "FSE", "CLS"],
    ["NPR", "DEG", "LN", "LOG", "1/x", "MDF"],
    ["PI", "SQRT", "x²", "^", "(", ")"],
  ];
  const labels = [
    ["2ndF", "sin", "cos", "tan", "F↔E", "CLS"],
    ["nPr", "→DEG", "ln", "log", "1/x", "MDF"],
    ["π", "√‾", "x²", "yˣ∧", "(", ")"],
  ];
  const seconds = [
    ["", "sin⁻¹", "cos⁻¹", "tan⁻¹", "DIGIT", "CA"],
    ["nCr", "→D.MS", "eˣ", "10ˣ", "n!", "STAT"],
    ["RND", "³√‾", "x³", "→rθ", "→xy", "BASE-n"],
  ];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 6; c++) {
      const id = ids[r][c];
      add(
        id,
        labels[r][c],
        sx[c],
        sy[r + 1],
        sw,
        sh,
        seconds[r][c],
        id === "2ndF" ? Style.Orange : id === "CLS" ? Style.Cls : 0,
      );
    }
  // テンキー
  const nx = [751, 815, 878, 942, 1006],
    ny = [316, 370, 424, 478],
    nw = 48,
    nh = 29;
  const numeric = [
    ["7", "8", "9", "/", "R-CM"],
    ["4", "5", "6", "*", "M+"],
    ["1", "2", "3", "-", ""],
    ["0", ".", "=", "+", ""],
  ];
  const nlabels = [
    ["7", "8", "9", "/", "R·CM"],
    ["4", "5", "6", "＊", "M+"],
    ["1", "2", "3", "−", ""],
    ["0", "•", "=", "+", ""],
  ];
  const nseconds = [
    ["°", "′", "″", "", ""],
    ["", "", "", "", "M−"],
    ["", "", "", "(−)", ""],
    ["", "DRG", "Exp", "", ""],
  ];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++)
      if (numeric[r][c])
        add(numeric[r][c], nlabels[r][c], nx[c], ny[r], nw, nh, nseconds[r][c], c === 4 ? 0 : Style.Number);
  add("ENTER", "↵", nx[4], ny[2], nw, ny[3] - ny[2] + nh, "P↔NP", Style.Enter);
  // 文字のキー（4段）
  add("TAB", "TAB", 115, 340, 35, 26);
  const shift1 = ["!", '"', "#", "$", "%", "&", "'", "<", ">", "@"];
  for (let i = 0; i < 10; i++) add("QWERTYUIOP"[i], "QWERTYUIOP"[i], 171 + i * 51.6, 340, 36, 26, shift1[i]);
  add("BS", "BS", 689, 340, 37, 26);
  add("CAPS", "CAPS", 116, 387, 43, 27, "", 0, "小文字");
  const shift2 = ["[", "]", "{", "}", "¥", "¦", "~", "⌂", "="];
  for (let i = 0; i < 9; i++) add("ASDFGHJKL"[i], "ASDFGHJKL"[i], 184 + i * 51.9, 387, 36, 27, shift2[i]);
  add(";", ";", 651, 387, 35, 27, ":");
  // 文字の側の ↵ は L 字：上は細く、下は 2 つ分の幅。
  add("ENTER", "↵", 676, 389, 54, 75, "P↔NP", Style.Enter);
  add("SHIFT", "SHIFT", 116, 436, 76, 27, "", Style.Orange);
  const commands = ["INPUT", "PRINT", "CONT", "RUN", "LIST", "SAVE", "LOAD"];
  for (let i = 0; i < 7; i++) add("ZXCVBNM"[i], "ZXCVBNM"[i], 209 + i * 52, 436, 35, 27, commands[i]);
  add(",", ",", 573, 436, 35, 27, "?");
  add("UP", "▲", 625, 436, 37, 27, "", Style.Cursor);
  add("RESET", "", 161, 493, 12, 12, "", Style.Reset);
  add("KANA", "カナ", 195, 484, 49, 26, "", 0, "−");
  add("SPACE", "", 260, 484, 244, 26, "", Style.Space);
  add("INS", "INS", 521, 484, 31, 26, "", 0, "DEL");
  add("LEFT", "◀", 571, 484, 36, 26, "", Style.Cursor);
  add("DOWN", "▼", 622, 484, 38, 26, "", Style.Cursor);
  add("RIGHT", "▶", 675, 484, 37, 26, "", Style.Cursor);
  return keys;
}

/**
 * キーの当たりの範囲（キーの上の印字まで含む。Windows 版の PocketLayout.KeyArea）。
 * @param {{x: number, y: number, w: number, h: number}} k キー（keysG850() の要素）。
 * @returns {{x: number, y: number, w: number, h: number}} 絵の単位の範囲。
 */
export const keyArea = k => ({ x: k.x - 14, y: k.y - 13, w: k.w + 28, h: k.h + 17 });
