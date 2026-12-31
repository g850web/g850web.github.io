// SPDX-License-Identifier: GPL-2.0-or-later
// 本体のケース：色、液晶や枠の位置、キーの並び、表示シンボルの位置（Windows 版の PocketLayout.cs・LcdGlass.cs と同じ。
// それぞれの機種の写真の画素で測ったもの）。描き方は casedraw.js にある。座標はケースの絵の単位（高さ 400、幅は系統ごと）。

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

// ---- 系統と位置 ----------------------------------------------------------------------------------
// 系統：PC-G850 系（G850・G850S・G850V・G850VS）、PC-E200 系（E200・E220・G802。G813 も E200 の見た目で描く）、PC-G815。
// 系統ごとに、写真の画素から絵の単位への変換、絵の幅、本体・パネル・ガラス・ドットの範囲、表示シンボルが変わる
// （Windows 版の PocketLayout.cs・LcdGlass.cs と同じ値）。setFamily() で切り替え、下の export let はその系統の値になる。
// G850 は PC-G850V の写真（幅 1200）の 0.77 倍、E200 は PC-E220 の写真の 0.651 倍、G815 は PC-G815 の写真の 0.537 倍。
const Scales = { G850: [0.77, 84, 40], E200: [0.651, 23.4, 17.4], G815: [0.537, 102.4, 472.4] };
let K = 0.77,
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

/** 絵の高さ（どの系統も 400）。 */
export const CanvasHeight = 400;
/** いまの系統（"G850"・"E200"・"G815"）。 */
export let family = "G850";
/** 絵の幅。 */
export let CanvasWidth = 800;
/** 本体の外形（左の出っ張りと右端の部品を含む）。 */
export let Body;
/** 液晶のまわりのパネル（ロゴと型番、行の目印、桁の目盛りを含む）。 */
export let Panel;
/** 液晶のガラス（表示シンボルを含む）。 */
export let LcdRegion;
/** 液晶のドットが並ぶ範囲（G850 は 144×48、E200・G815 は 144×32）。 */
export let DotRegion;
/** 見せるドットの行数（G850 は 48、E200・G815 は 32）。 */
export let Rows = 48;
/** 表示シンボルの大文字の高さ（絵の単位）。 */
export let LegendCap;
/**
 * 表示シンボルの一覧：name 名前、left・right インクの左右の端、middle 段の中心（絵の単位）、bit 点灯のビット、
 * boxed 塗った四角に抜いた文字か。
 * @type {{name: string, left: number, right: number, middle: number, bit: number, boxed: boolean}[]}
 */
export let Legends;

/**
 * 字の間でドットのない所か（E200 系の液晶は、5×7 の字を 6×8 の升に置くので、升の右 1 列と下 1 行にドットがない。
 * G815 は字の間なしにドットが並ぶ。Windows 版の LcdSize.Gap）。
 * @param {number} x ドットの列。
 * @param {number} y ドットの行。
 * @returns {boolean}
 */
export const dotGap = (x, y) => family === "E200" && (x % 6 === 5 || y % 8 === 7);

// ---- 表示シンボル --------------------------------------------------------------------------------
// G850 系：PC-G850VS のガラスの接写（画素。ガラスは 155,495〜1490,905）で測り、LcdRegion に同じ割合で置く。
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
// PC-G813 のガラスの接写で測ったもの（全体の写真の画素。上の段は y 642、下の段は y 805）。E200 系のガラスは G813 と
// 同じなので、これを字の升の単位（升 0 が x 175、1 升 31.6 画素）にして、PC-E220 の写真の升に置く。
// [名前, 左端, 右端, 上の段か, 点灯のビット, 塗った四角に抜いた文字か]
const G813Measured = [
  ["BUSY", 185, 228, true, 15, false],
  ["CAPS", 275, 320, true, 6, false],
  ["カナ", 352, 372, true, 7, false],
  ["小", 422, 432, true, 8, false],
  ["2ndF", 525, 563, true, 5, false],
  ["DE", 587, 605, true, 10, false],
  ["G", 605, 615, true, 11, false],
  ["RAD", 615, 652, true, 12, false],
  ["CONST", 673, 728, true, 13, false],
  ["M", 780, 790, true, 9, true],
  ["E", 863, 871, true, 17, false],
  ["BATT", 897, 926, true, 16, true],
  ["RUN", 244, 278, false, 0, false],
  ["PRO", 305, 340, false, 1, false],
  ["CASL", 372, 415, false, 3, false],
  ["TEXT", 451, 493, false, 2, false],
  ["STAT", 733, 772, false, 4, false],
  ["PRINT", 822, 868, false, 14, false],
];
// PC-G815 の写真で測ったもの（上の段は y 670、下の段は y 822）。
const G815Measured = [
  ["BUSY", 290, 332, true, 15, false],
  ["CAPS", 372, 412, true, 6, false],
  ["カナ", 442, 460, true, 7, false],
  ["小", 505, 515, true, 8, false],
  ["2ndF", 599, 633, true, 5, false],
  ["DE", 655, 673, true, 10, false],
  ["G", 673, 683, true, 11, false],
  ["RAD", 683, 715, true, 12, false],
  ["CONST", 734, 785, true, 13, false],
  ["M", 829, 839, true, 9, true],
  ["E", 908, 916, true, 17, false],
  ["BATT", 937, 963, true, 16, true],
  ["RUN", 360, 390, false, 0, false],
  ["PRO", 412, 443, false, 1, false],
  ["CASL", 458, 497, false, 3, false],
  ["TEXT", 530, 570, false, 2, false],
  ["STAT", 788, 825, false, 4, false],
  ["PRINT", 856, 900, false, 14, false],
];

/**
 * いまの系統の表示シンボルの一覧を作る（X・Y・LcdRegion がその系統の値になってから呼ぶ）。
 * @returns {{name: string, left: number, right: number, middle: number, bit: number, boxed: boolean}[]}
 */
function legendsOf() {
  const legend = (name, left, right, middle, bit, boxed) => ({ name, left, right, middle, bit, boxed });
  if (family === "G815")
    return G815Measured.map(([name, left, right, above, bit, boxed]) =>
      legend(name, X(left), X(right), Y(above ? 670 : 822), bit, boxed),
    );
  if (family === "E200")
    return G813Measured.map(([name, left, right, above, bit, boxed]) => {
      const from = 173 + ((left - 175) / 31.6) * 24.5;
      return legend(name, X(from), X(from + ((right - left) / 31.6) * 24.5), Y(above ? 189 : 317), bit, boxed);
    });
  const x = px => LcdRegion.x + ((px - 155) / 1335) * LcdRegion.w;
  return Measured.map(([name, left, right, middle, bit, boxed]) =>
    legend(name, x(left), x(right), LcdRegion.y + ((middle - 495) / 410) * LcdRegion.h, bit, boxed),
  );
}

/**
 * 系統を切り替える（座標の取り方、絵の幅、本体・パネル・ガラス・ドットの範囲、表示シンボルが変わる）。
 * @param {"G850" | "E200" | "G815"} next 系統。ほかの値は G850。
 */
export function setFamily(next) {
  family = next in Scales ? next : "G850";
  [K, OX, OY] = Scales[family];
  const pick = values => values[family];
  CanvasWidth = pick({ G850: 800, E200: 862, G815: 856 });
  Body = pick({ G850: P(87, 43, 1031, 514), E200: P(26, 22, 1322, 608), G815: P(108, 478, 1582, 737) });
  Panel = pick({ G850: P(102, 86, 625, 232), E200: P(91, 155, 749, 187), G815: P(125, 528, 960, 352) });
  LcdRegion = pick({ G850: P(155, 139, 527, 155), E200: P(154, 179, 617, 149), G815: P(272, 660, 710, 178) });
  DotRegion = pick({ G850: P(210.3, 148, 407, 137), E200: P(173, 197, 588, 110), G815: P(281, 680, 693, 132) });
  Rows = family === "G850" ? 48 : 32;
  LegendCap = pick({ G850: LcdRegion.h * 0.05, E200: L(7.75), G815: L(10) });
  Legends = legendsOf();
}
setFamily("G850");

// ---- キー ---------------------------------------------------------------------------------------
// style 0 ふつう、1 BASIC、2 橙（2ndF・SHIFT）、3 TEXT、4 ↵、5 CLS、6 テンキー、7 RESET 穴、8 SPACE、9 カーソル、
// 10 灰色（E200 系）、11 緑（E200 系）、12 青（E200 の R·CM・M+）、13 黒（E200 系の文字キー）、
// 14 枠つきの金色の印字の灰色キー（E200 系の MDF・)）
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
  Grey: 10,
  Green: 11,
  Blue: 12,
  Black: 13,
  GreyBoxed: 14,
};

/** 系統ごとの、選べる外観（キーの並びは同じで、色と印字が違う）。E200 系の外観は G813 の ROM でも使う。 */
export const Appearances = {
  G850: ["PC-G850", "PC-G850S", "PC-G850V", "PC-G850VS"],
  E200: ["PC-E200", "PC-E220", "PC-G801", "PC-G802", "PC-G811"],
  G815: ["PC-G815"],
};

/**
 * いまの系統の、外観 model のキーの並び。
 * @param {string} model 外観（Appearances のどれか）。
 * @returns {ReturnType<typeof keysG850>}
 */
export const keysOf = model => (family === "E200" ? keysE200(model) : family === "G815" ? keysG815() : keysG850());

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

/**
 * キーを並べる関数を作る（写真の画素で左上・幅・高さを渡す）。
 * @param {object[]} keys 足す先。
 */
const adder =
  keys =>
  (id, label, x, y, w, h, shift = "", style = 0, lower = "") =>
    keys.push({ id, label, ...P(x, y, w, h), shift, style, lower });

/** 関数のキー（3 段×6 列）の名前。キーの番号は系統で共通なので、G850 の名前を使う。 */
const FunctionIds = [
  ["2ndF", "SIN", "COS", "TAN", "FSE", "CLS"],
  ["NPR", "DEG", "LN", "LOG", "1/x", "MDF"],
  ["PI", "SQRT", "x²", "^", "(", ")"],
];
/** テンキーの名前。 */
const NumericIds = [
  ["7", "8", "9", "/", "R-CM"],
  ["4", "5", "6", "*", "M+"],
  ["1", "2", "3", "-", ""],
  ["0", ".", "=", "+", ""],
];

/**
 * PC-E200 系のキーの並び（PC-E220 の写真で測った値。Windows 版の PocketLayout.Builder.E200）。キーの番号は G850 と
 * 同じなので、送る番号の G850 の名前を使う。E220 は一部の刻印が違う（CAL は G850 の BASIC、BASIC は TEXT など）。
 * PC-E200 は G850 と同じ名前。PC-G802・G811 は E200 と同じ刻印で、Exp の位置は =（上に Exp）、BASIC の上に ASMBL、
 * ) の上に BASE-n。PC-G801 は E200 と同じ刻印。
 * @param {string} model "PC-E200"・"PC-E220"・"PC-G801"・"PC-G802"・"PC-G811"。
 * @returns {ReturnType<typeof keysG850>}
 */
export function keysE200(model) {
  const keys = [],
    add = adder(keys);
  const g802 = model === "PC-G802" || model === "PC-G811",
    g801 = model === "PC-G801",
    e200 = model === "PC-E200",
    e220 = !e200 && !g802 && !g801,
    named = !e220;
  // 液晶の右：6 列×3 段（灰色）。キーの番号は位置で決まる：E220 の 3 段目は、G850 で √・x²・yˣ の番号で yˣ・√・x² を送る。
  const sx = [890, 956.1, 1022.2, 1088.3, 1154.4, 1220.5],
    sy = [148, 204, 260];
  const labels = named
    ? [
        ["2ndF", "sin", "cos", "tan", "F↔E", "CLS"],
        ["nPr", "→DEG", "ln", "log", "1/x", "MDF"],
        ["π", "√‾", "x²", "yˣ∧", "(", ")"],
      ]
    : [
        ["2ndF", "sin", "cos", "tan", "FSE", "C·CE"],
        ["hyp", "→DEG", "ln", "log", "1/x", "MDF"],
        ["n!", "yˣ", "√‾", "x²", "(", ")"],
      ];
  const seconds = named
    ? [
        ["", "sin⁻¹", "cos⁻¹", "tan⁻¹", "DIGIT", "CA"],
        ["nCr", "→D.MS", "eˣ", "10ˣ", "n!", "STAT"],
        ["RND", "³√‾", "x³", "→rθ", "→xy", g802 ? "BASE-n" : ""],
      ]
    : [
        ["", "sin⁻¹", "cos⁻¹", "tan⁻¹", "DIGIT", "CA"],
        ["archyp", "→D.MS", "eˣ", "10ˣ", "→rθ", "STAT"],
        ["π", "ˣ√y", "³√‾", "Δ%", "→xy", "ASMBL"],
      ];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 6; c++) {
      const id = FunctionIds[r][c];
      // PC-E200 の関数キーは黒、E220 は灰色。
      const style =
        id === "2ndF"
          ? Style.Orange
          : id === "CLS"
            ? Style.Cls
            : e200
              ? Style.Black
              : id === "MDF" || id === ")"
                ? Style.GreyBoxed
                : Style.Grey;
      add(id, labels[r][c], sx[c], sy[r], 40, 27, seconds[r][c], style);
    }
  // テンキー（黒）。PC-E200・G801 は R·CM・M+ が青。
  const nx = [889.5, 970.7, 1051.9, 1133.1, 1214.3],
    ny = [333, 401, 469, 537];
  const nlabels = named
    ? [
        ["7", "8", "9", "/", "R·CM"],
        ["4", "5", "6", "＊", "M+"],
        ["1", "2", "3", "−", ""],
        ["0", "•", g802 ? "=" : "Exp", "+", ""],
      ]
    : [
        ["7", "8", "9", "÷/", "RM"],
        ["4", "5", "6", "×＊", "M+"],
        ["1", "2", "3", "−", ""],
        ["0", "•", "+/−", "+", ""],
      ];
  const nseconds = named
    ? [
        ["", "", "", "", ""],
        ["", "", "", "", "M−"],
        ["", "", "", "(−)", ""],
        ["", "DRG", g802 ? "Exp" : "", "", ""],
      ]
    : [
        ["", "", "", "", "x→M"],
        ["", "", "", "", "M−"],
        ["", "", "", "(−)", ""],
        ["", "DRG", "Exp", "", ""],
      ];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++)
      if (NumericIds[r][c])
        add(
          NumericIds[r][c],
          nlabels[r][c],
          nx[c],
          ny[r],
          56,
          35,
          nseconds[r][c],
          (e200 || g801) && c === 4 ? Style.Blue : Style.Number,
        );
  add("ENTER", named ? "↵" : "(=)", nx[4], ny[2], 56, ny[3] - ny[2] + 35, "P↔NP", Style.Enter);
  // 文字のキー（4 段）。RESET の穴は OFF（右端 138）と A（左端 193）のちょうど中間。
  add("ON/BRK", "ON", 100, 380, 38, 33, "", Style.Grey, "BREAK");
  add("OFF", "OFF", 100, 440, 38, 33, "", Style.Grey);
  add("RESET", "", 158.5, 449.5, 14, 14, "", Style.Reset);
  const shift1 = ["!", '"', "#", "$", "%", "&", "⎕", "<", ">", "@"];
  for (let i = 0; i < 10; i++)
    add("QWERTYUIOP"[i], "QWERTYUIOP"[i], 180 + i * 62.8, 380, 41, 33, shift1[i], Style.Black);
  add("BS", "BS", 806, 380, 43, 33, "", Style.Grey);
  const shift2 = ["[", "]", "{", "}", named ? "¥" : "\\", "¦", "~", "⌂", "="];
  for (let i = 0; i < 9; i++)
    add("ASDFGHJKL"[i], "ASDFGHJKL"[i], 193 + i * 62.8, 440, 41, 33, shift2[i], Style.Black);
  add("INS", "INS", 792, 440, 57, 33, named ? "DEL" : "", Style.Grey);
  // CAL・BASIC（E220）、BASIC・TEXT（E200）。上に枠つきの印字（TEXT・ENG、なし・CASL）
  add("BASIC", named ? "BASIC" : "CAL", 96, 500, 45, 34, e220 ? "TEXT" : g802 ? "ASMBL" : "", Style.Green);
  add("TEXT", named ? "TEXT" : "BASIC", 160, 500, 45, 34, e220 ? "ENG" : "CASL", Style.Green);
  const commands = ["INPUT", "PRINT", "CONT", "RUN", "LIST", "SAVE", "LOAD"];
  for (let i = 0; i < 7; i++)
    add("ZXCVBNM"[i], "ZXCVBNM"[i], 224 + i * 62.8, 500, 41, 34, commands[i], Style.Black);
  add(",", ",", 224 + 7 * 62.8, 500, 41, 34, "?", Style.Grey);
  add(";", ";", 224 + 8 * 62.8, 500, 41, 34, ":", Style.Grey);
  add("CONST", named ? "CONST" : "DEL", 792, 500, 57, 34, "", Style.Grey);
  add("SHIFT", "SHIFT", 95, 560, 78, 33, "", Style.Orange);
  add("CAPS", "CAPS", 190, 560, 43, 33, "", Style.Grey, named ? "小文字" : "");
  add("KANA", named ? "カナ" : "ANS", 252, 560, 43, 33, named ? "−" : "", Style.Grey);
  add("TAB", "TAB", 323, 560, 63, 33, "", Style.Grey);
  add("SPACE", "SPACE", 415, 560, 103, 33, "", Style.Space);
  add("DOWN", "↓", 539, 560, 41, 33, e220 ? "STO" : "", Style.Grey);
  add("UP", "↑", 601, 560, 41, 33, e220 ? "RCL" : "", Style.Grey);
  add("LEFT", "◀", 665, 560, 41, 33, "", Style.Cursor);
  add("RIGHT", "▶", 729, 560, 41, 33, "", Style.Cursor);
  add("ANS", named ? "ANS" : "CONST", 792, 560, 57, 33, "", Style.Grey);
  return keys;
}

/**
 * PC-G815 のキーの並び（写真で測った値。Windows 版の PocketLayout.Builder.G815）。G813 と同じキー・番号で、キーは
 * どれも暗く、名前の色で分ける。↓↑ は ▼▲。
 * @returns {ReturnType<typeof keysG850>}
 */
export function keysG815() {
  const keys = [],
    add = adder(keys);
  const sx = [1118, 1192.4, 1266.8, 1341.2, 1415.6, 1490],
    sy = [640, 706, 772];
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
      const id = FunctionIds[r][c];
      add(id, labels[r][c], sx[c], sy[r], 50, 32, seconds[r][c], id === "2ndF" ? Style.Orange : id === "CLS" ? Style.Cls : Style.Grey);
    }
  const nx = [1125, 1219, 1313, 1407, 1501],
    ny = [852, 933, 1014, 1095];
  const nlabels = [
    ["7", "8", "9", "/", "R·CM"],
    ["4", "5", "6", "＊", "M+"],
    ["1", "2", "3", "−", ""],
    ["0", "•", "=", "+", ""],
  ];
  const nseconds = [
    ["", "", "", "", ""],
    ["", "", "", "", "M−"],
    ["", "", "", "(−)", ""],
    ["", "DRG", "Exp", "", ""],
  ];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++)
      if (NumericIds[r][c]) add(NumericIds[r][c], nlabels[r][c], nx[c], ny[r], 65, 45, nseconds[r][c], Style.Number);
  add("ENTER", "↵", nx[4], ny[2], 65, ny[3] - ny[2] + 45, "P↔NP", Style.Enter);
  add("ON/BRK", "ON", 190, 905, 52, 40, "", Style.Grey, "BREAK");
  add("OFF", "OFF", 190, 975, 52, 42, "", Style.Grey);
  add("RESET", "", 263, 988, 18, 18, "", Style.Reset);
  const shift1 = ["!", '"', "#", "$", "%", "&", "⎕", "<", ">", "@"];
  for (let i = 0; i < 10; i++)
    add("QWERTYUIOP"[i], "QWERTYUIOP"[i], 287 + i * 74.2, 905, 46, 40, shift1[i], Style.Black);
  add("BS", "BS", 1028, 905, 52, 40, "", Style.Grey);
  const shift2 = ["[", "]", "{", "}", "¥", "¦", "~", "⌂", "="];
  for (let i = 0; i < 9; i++) add("ASDFGHJKL"[i], "ASDFGHJKL"[i], 302 + i * 75, 977, 46, 40, shift2[i], Style.Black);
  add("INS", "INS", 1010, 977, 70, 40, "DEL", Style.Grey);
  add("BASIC", "BASIC", 180, 1045, 52, 43, "ASMBL", Style.Green);
  add("TEXT", "TEXT", 255, 1045, 57, 43, "C", Style.Green);
  const commands = ["INPUT", "PRINT", "CONT", "RUN", "LIST", "SAVE", "LOAD"];
  for (let i = 0; i < 7; i++) add("ZXCVBNM"[i], "ZXCVBNM"[i], 340 + i * 75, 1045, 47, 43, commands[i], Style.Black);
  add(",", ",", 340 + 7 * 75, 1045, 47, 43, "?", Style.Grey);
  add(";", ";", 340 + 8 * 75, 1045, 47, 43, ":", Style.Grey);
  add("CONST", "CONST", 1007, 1045, 73, 43, "", Style.Grey);
  add("SHIFT", "SHIFT", 180, 1112, 80, 43, "", Style.Orange);
  add("CAPS", "CAPS", 295, 1112, 50, 43, "", Style.Grey, "小文字");
  add("KANA", "カナ", 368, 1112, 54, 43, "−", Style.Grey);
  add("TAB", "TAB", 450, 1112, 82, 43, "", Style.Grey);
  add("SPACE", "SPACE", 565, 1112, 117, 43, "", Style.Space);
  add("DOWN", "▼", 712, 1112, 50, 43, "", Style.Cursor);
  add("UP", "▲", 790, 1112, 50, 43, "", Style.Cursor);
  add("LEFT", "◀", 862, 1112, 56, 43, "", Style.Cursor);
  add("RIGHT", "▶", 935, 1112, 55, 43, "", Style.Cursor);
  add("ANS", "ANS", 1008, 1112, 72, 43, "", Style.Grey);
  return keys;
}
