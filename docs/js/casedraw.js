// SPDX-License-Identifier: GPL-2.0-or-later
// 本体のケース、キー、液晶のガラスと表示シンボルを canvas に描く（Windows 版の PocketView.cs の、PC-G850 系・PC-E200 系・
// PC-G815 の部分。G813 の本体は描かない）。何をどこに描くかは layout.js にある。座標はケースの絵の単位（layout.js の X・Y）。
import {
  Black,
  DotRegion,
  Ghost,
  Glass,
  GlassBottom,
  GlassTop,
  Ink,
  L,
  LcdRegion,
  LegendCap,
  Legends,
  P,
  Panel,
  Print,
  Style,
  White,
  X,
  Y,
  bodyColors,
  css,
  family,
  mix,
  rgb,
} from "./layout.js";

// ---- 書体 --------------------------------------------------------------------------------------
// Windows の書体、次に macOS・Linux・Android のもの（Windows 版の Paint.cs の並び）。
const Latin = 'Arial,"Liberation Sans",Helvetica,Roboto,sans-serif',
  Narrow = '"Arial Narrow","Liberation Sans Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif',
  Kana = '"Yu Gothic UI","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP",sans-serif',
  // ロゴの書体（Windows 版の Paint.Heavy・Gothic）。
  Heavy = '"Arial Black","Liberation Sans",Arial,sans-serif',
  Gothic = '"Century Gothic","URW Gothic","TeX Gyre Adventor",Arial,sans-serif';

/**
 * 日本語の文字を含むか。
 * @param {string} s 文字列。
 * @returns {boolean}
 */
const hasKana = s => /[\u3000-\u9fff\uff61-\uff9f]/.test(s);

// ---- 図形 --------------------------------------------------------------------------------------
/**
 * 角の丸い四角の道を作る（塗る・線を引くのは呼ぶ側）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{x: number, y: number, w: number, h: number}} r 範囲。
 * @param {number | number[]} radius 角の半径（配列なら左上・右上・右下・左下）。
 */
function roundRect(g, r, radius) {
  g.beginPath();
  if (g.roundRect) g.roundRect(r.x, r.y, r.w, r.h, radius);
  else g.rect(r.x, r.y, r.w, r.h);
}

/**
 * 範囲 r の上から下（across なら左から右）への 2 色のグラデーション。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{x: number, y: number, w: number, h: number}} r 範囲。
 * @param {object} from 始まりの色。
 * @param {object} to 終わりの色。
 * @param {boolean} [across=false] 横に変えるか。
 * @returns {CanvasGradient}
 */
function gradient(g, r, from, to, across = false) {
  const gr = across ? g.createLinearGradient(r.x, 0, r.x + r.w, 0) : g.createLinearGradient(0, r.y, 0, r.y + r.h);
  gr.addColorStop(0, css(from));
  gr.addColorStop(1, css(to));
  return gr;
}

/**
 * 左上と右下の端から範囲を作る。
 * @returns {{x: number, y: number, w: number, h: number}}
 */
const ltrb = (left, top, right, bottom) => ({ x: left, y: top, w: right - left, h: bottom - top });

/**
 * 点を順に結ぶ折れ線を引く。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {object} colour 色。
 * @param {number} width 線の太さ。
 * @param {[number, number][]} pts 点の並び（2 つ以上）。
 * @param {boolean} [closed=false] 閉じるか。
 */
function lines(g, colour, width, pts, closed = false) {
  g.strokeStyle = css(colour);
  g.lineWidth = width;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(...pts[0]);
  for (const p of pts.slice(1)) g.lineTo(...p);
  if (closed) g.closePath();
  g.stroke();
}

/**
 * 角ごとに丸みの違う多角形の道を作る（radius[i] が点 i の丸み。0 なら角のまま）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {[number, number][]} pts 点。
 * @param {number[]} radius 点ごとの丸みの半径。
 */
function roundedPolygon(g, pts, radius) {
  const n = pts.length,
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath();
  g.moveTo(...mid(pts[n - 1], pts[0]));
  for (let i = 0; i < n; i++) g.arcTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]), radius[i]);
  g.closePath();
}

/**
 * 楕円（円）を塗る。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {number} cx 中心の x。
 * @param {number} cy 中心の y。
 * @param {number} r 半径。
 */
function circle(g, cx, cy, r) {
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
}

// ---- 文字 --------------------------------------------------------------------------------------
/**
 * 文字を範囲の中央に描く（入らなければ縮める。Windows 版の Paint.KeyText）。日本語は日本語の書体にする。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} s 文字列。空なら何もしない。
 * @param {{x: number, y: number, w: number, h: number}} area 範囲。
 * @param {number} size 書体の大きさ（絵の単位）。
 * @param {object} colour 色。
 * @param {boolean} bold 太字にするか。
 * @param {string} [family=Latin] 書体。
 * @param {boolean} [italic=false] 斜体にするか。
 */
export function keyText(g, s, area, size, colour, bold, family = Latin, italic = false) {
  if (!s) return;
  if (hasKana(s)) family = Kana;
  const font = px => `${italic ? "italic " : ""}${bold ? "bold " : ""}${px}px ${family}`;
  g.save();
  g.font = font(size);
  const w = g.measureText(s).width;
  if (w > area.w - 1) g.font = font(Math.max(1, (size * (area.w - 1)) / w));
  g.fillStyle = css(colour);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(s, area.x + area.w / 2, area.y + area.h / 2);
  g.restore();
}

/**
 * 実機で測った範囲に、文字のインクがぴったり収まるように描く（大文字の高さを top〜bottom、インクの幅を left〜right に合わせる。
 * Windows 版の Paint.LetteringIn）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} s 文字列。
 * @param {number} left インクの左端。
 * @param {number} right インクの右端。
 * @param {number} top 大文字の上端。
 * @param {number} bottom ベースライン。
 * @param {object} colour 色。
 * @param {{family?: string, bold?: boolean, shear?: number}} [options] 書体（省けば文字で選ぶ）、太字か（省けば true）、
 *   右への傾き（C-LANGUAGE などのロゴ）。
 */
export function lettering(g, s, left, right, top, bottom, colour, { family, bold = true, shear = 0 } = {}) {
  g.save();
  g.font = `${bold ? "bold " : ""}100px ${family ?? (hasKana(s) ? Kana : Latin)}`;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  const m = g.measureText(s),
    cap = g.measureText("H").actualBoundingBoxAscent || 72,
    ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || m.width,
    wide = shear > 0 ? ink * 1.12 : ink;
  g.fillStyle = css(colour);
  g.translate(left, top);
  g.scale((right - left) / wide, (bottom - top) / cap);
  if (shear) g.transform(1, 0, -shear, 1, 0, 0);
  g.translate(m.actualBoundingBoxLeft + cap * shear, cap);
  g.fillText(s, 0, 0);
  g.restore();
}

/**
 * 書体で描いた文字のインクの幅（大きさ 100 のとき）。
 * @param {CanvasRenderingContext2D} g 測るのに使う canvas。
 * @param {string} s 文字列。
 * @returns {number}
 */
function inkWidth(g, s) {
  g.save();
  g.font = `bold 100px ${Latin}`;
  const m = g.measureText(s);
  g.restore();
  return m.actualBoundingBoxLeft + m.actualBoundingBoxRight || m.width;
}

// ---- ロゴ --------------------------------------------------------------------------------------
// SHARP のロゴ。Windows 版の CaseArt.Sharp（PC-E500 の形の 6 台の写真から）。高さ 100、幅 715.5 の輪郭。
const SharpPath =
  "M4.1,15.4 1.9,19.6 0.4,25.4 2.1,34.2 5.8,41.2 14.2,48.2 25.8,53.3 36.6,56.7 93.1,67.0 99.3,70.5 100.9,72.5 101.5,75.0 100.4,78.3 96.7,81.1 " +
  "89.5,82.8 83.2,82.8 62.1,79.7 50.0,77.0 33.5,72.1 16.4,65.4 12.0,65.0 8.5,67.1 0.7,81.2 0.0,86.2 2.6,89.2 28.5,97.6 39.7,99.5 110.1,99.6 " +
  "117.7,98.7 124.4,95.5 132.0,90.3 137.7,83.3 139.9,77.9 141.0,72.5 139.8,63.3 135.0,54.2 126.2,47.2 117.7,42.9 102.0,38.5 51.8,29.5 44.7,26.4 " +
  "42.8,24.6 42.0,22.1 43.0,18.5 47.4,16.6 68.4,16.7 88.6,20.0 107.9,24.9 120.9,29.1 126.2,29.5 128.9,27.5 134.5,13.3 134.7,8.3 132.5,5.8 " +
  "120.0,2.3 107.0,0.0 32.6,0.1 26.3,1.1 15.1,5.4 8.4,10.4ZM148.1,2.2 147.3,5.4 147.3,92.1 147.9,95.8 149.3,97.9 153.6,99.1 173.8,99.2 " +
  "178.7,98.7 180.7,97.7 182.2,93.7 182.5,62.1 184.5,59.8 189.9,59.2 232.5,59.2 241.9,60.3 243.6,61.7 244.5,64.6 244.3,87.9 244.8,94.2 " +
  "246.2,97.3 248.6,98.7 251.7,99.2 275.0,99.1 278.3,97.8 279.1,94.6 278.8,3.4 277.5,1.6 273.3,0.4 251.7,0.4 247.7,0.9 245.8,1.9 244.1,8.3 " +
  "244.0,34.6 242.3,37.0 238.7,37.5 195.3,37.5 185.0,36.7 182.8,35.0 182.0,31.7 181.8,7.5 181.1,3.8 179.8,1.9 175.1,0.5 154.9,0.4 " +
  "150.5,1.0ZM284.1,95.0 284.8,97.8 287.2,99.1 303.7,99.2 306.9,98.6 310.1,95.8 318.8,80.8 321.2,78.5 323.9,77.3 376.8,77.1 381.3,77.7 " +
  "384.8,79.7 395.5,95.8 399.6,98.9 405.5,99.6 433.7,99.6 436.8,99.0 438.1,97.1 436.0,91.2 384.0,4.2 381.3,2.0 377.2,1.0 356.2,0.4 342.3,1.2 " +
  "339.6,2.0 337.8,3.8 293.3,79.2 285.7,90.4ZM351.3,27.0 353.5,26.8 355.9,28.8 367.9,48.8 369.4,52.5 367.8,54.8 364.7,55.4 346.8,55.4 " +
  "339.2,54.8 337.3,53.7 336.9,51.7 338.4,47.9ZM442.7,2.2 441.8,5.8 441.4,54.2 441.8,94.2 442.3,96.6 443.7,98.4 450.3,99.6 470.9,99.6 " +
  "474.5,99.1 476.1,97.8 476.7,94.6 476.3,39.6 477.1,20.0 478.0,18.0 479.9,16.9 497.4,15.4 518.4,17.1 527.8,20.3 532.3,23.1 534.6,25.8 " +
  "536.2,30.0 536.0,34.2 534.3,37.5 530.5,41.1 525.6,44.1 520.7,45.8 513.5,47.1 500.5,47.0 490.6,45.8 485.3,46.8 482.5,49.2 480.5,53.3 " +
  "480.7,56.2 482.7,59.5 520.7,92.9 528.3,98.6 535.9,99.6 569.5,99.6 575.9,98.5 576.0,96.2 573.1,92.5 541.3,65.8 539.3,62.9 539.6,61.4 " +
  "541.3,60.0 551.1,57.1 563.7,50.7 570.3,44.5 572.4,41.2 574.8,32.9 574.3,24.6 571.0,17.1 562.8,9.2 557.9,6.4 544.0,2.0 528.7,0.0 452.5,0.0 " +
  "444.5,1.0ZM582.9,97.4 584.8,99.0 590.1,99.6 612.1,99.6 615.5,98.5 616.5,96.7 617.0,92.1 616.7,72.9 617.2,68.3 618.9,66.5 641.7,68.3 " +
  "661.4,68.2 679.3,65.0 687.8,62.3 696.8,58.0 707.8,49.2 711.2,45.0 714.1,39.6 715.5,33.3 715.5,28.8 714.1,22.5 711.3,17.1 706.2,11.5 " +
  "697.3,6.2 684.7,2.1 674.4,0.5 596.0,0.0 583.6,1.7 582.3,3.8 581.7,10.4 581.6,89.2ZM617.2,20.0 618.1,18.5 620.2,17.5 631.4,16.3 647.5,16.3 " +
  "658.3,17.3 665.9,20.1 672.1,24.2 675.6,29.2 676.1,33.8 674.0,38.3 670.8,42.0 665.9,45.4 661.0,47.0 652.0,48.3 638.5,48.3 621.5,46.0 " +
  "618.6,44.5 617.2,41.7 616.6,25.8Z";
const SharpWidth = 715.5;
let sharpPath2D = null;

// 「GRAPHIC」のロゴ（Windows 版の GraphicLogo.cs）。接写の写真（画素、x 10〜269・y 87.5〜117）で写し取った輪郭。
// 字ごとに外形（[x, y, 角の丸み]）を持ち、A の穴は偶奇の規則であける。
const LogoLeft = 10,
  LogoTop = 87.5,
  LogoRight = 269,
  LogoBottom = 117,
  r = 1.2;
const LogoShapes = [
  // G
  [
    [10, 88, 6],
    [45, 88, r],
    [45, 95, 0],
    [18.8, 95, 1],
    [18.8, 110, 1],
    [36, 110, 1],
    [36, 106.3, 0.5],
    [27.4, 106.3, 0],
    [27.4, 99, 0],
    [45, 99, 0],
    [45, 117, r],
    [10, 117, 6],
  ],
  // R
  [
    [47.5, 88, r],
    [84.6, 88, r],
    [84.6, 104.9, r],
    [83, 106.4, 0],
    [90.3, 117, r],
    [80.5, 117, r],
    [76.5, 106.4, 0],
    [56.5, 106.4, 0],
    [56.5, 117, r],
    [47.5, 117, r],
    [47.5, 99, 0],
    [77, 99, 1],
    [77, 95, 1],
    [47.5, 95, 0],
  ],
  // A
  [
    [92, 117, r],
    [93.9, 88, 2.5],
    [106.4, 88, r],
    [129.3, 117, r],
    [119.3, 117, 0],
    [112.7, 110.4, 0.5],
    [101.1, 110.4, 0.5],
    [101.1, 117, 0],
  ],
  // P
  [
    [133.5, 88, r],
    [170, 88, r],
    [170, 106, r],
    [141.8, 106, 0],
    [141.8, 117, r],
    [133.5, 117, r],
    [133.5, 99, 0],
    [162, 99, 1],
    [162, 95, 1],
    [133.5, 95, 0],
  ],
  // H
  [
    [174.4, 88, r],
    [183.8, 88, r],
    [183.8, 99, 0],
    [206, 99, 0],
    [206, 88, r],
    [216, 88, r],
    [216, 117, r],
    [206, 117, r],
    [206, 106, 0],
    [183.8, 106, 0],
    [183.8, 117, r],
    [174.4, 117, r],
  ],
  // I
  [
    [219, 88, r],
    [229, 88, r],
    [229, 117, r],
    [219, 117, r],
  ],
  // C
  [
    [232, 87.5, 6],
    [269, 87.5, r],
    [269, 94, r],
    [242.5, 94, 1.5],
    [242.5, 109, 1.5],
    [269, 109, r],
    [269, 116, r],
    [232, 116, 6],
  ],
  // A の穴
  [
    [101.1, 105, 0.5],
    [101.1, 97.6, 0.5],
    [108.5, 105, 0.5],
  ],
];

/**
 * GRAPHIC のロゴを、写真の x・y・幅・高さの所に塗る。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {number} x 写真の x。
 * @param {number} y 写真の y。
 * @param {number} w 写真の幅。
 * @param {number} h 写真の高さ。
 * @param {object} colour 色。
 */
function drawGraphicLogo(g, x, y, w, h, colour) {
  const sx = w / (LogoRight - LogoLeft),
    sy = h / (LogoBottom - LogoTop);
  g.save();
  g.translate(X(x), Y(y));
  g.scale(L(sx), L(sy));
  g.translate(-LogoLeft, -LogoTop);
  const path = new Path2D();
  for (const shape of LogoShapes) {
    const sub = new Path2D(),
      n = shape.length,
      mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    sub.moveTo(...mid(shape[n - 1], shape[0]));
    for (let i = 0; i < n; i++) sub.arcTo(shape[i][0], shape[i][1], ...mid(shape[i], shape[(i + 1) % n]), shape[i][2]);
    sub.closePath();
    path.addPath(sub);
  }
  g.fillStyle = css(colour);
  g.fill(path, "evenodd");
  g.restore();
}

/**
 * SHARP のロゴを範囲いっぱいに塗る。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{x: number, y: number, w: number, h: number}} area 範囲。
 * @param {object} [colour=White] 色。
 */
function drawSharp(g, area, colour = White) {
  sharpPath2D ??= new Path2D(SharpPath);
  g.save();
  g.translate(area.x, area.y);
  g.scale(area.w / SharpWidth, area.h / 100);
  g.fillStyle = css(colour);
  g.fill(sharpPath2D, "evenodd");
  g.restore();
}

// ---- ケース ------------------------------------------------------------------------------------
/**
 * ケース全体（キーを含む）を描く。液晶のガラスとドットは描かない（drawGlass・drawSymbols と lcd.js が描く）。
 * @param {CanvasRenderingContext2D} g 描く先（ケースの絵の単位で描けるよう変換を設定しておく）。
 * @param {object[]} keys keysOf() のキー。
 * @param {string} model 外観（layout.js の Appearances のどれか）。
 */
export function drawCase(g, keys, model) {
  if (family === "E200") drawBodyE200(g, model);
  else if (family === "G815") drawBodyG815(g, model);
  else drawBody(g, model);
  drawTransportFrame(g);
  for (const k of keys) drawKey(g, k, false, true, model);
}

/**
 * 外形を塗り、縁を引く（角ごとの丸み）。塗る前に clip したいときは、そのあとで呼ぶ側が描く。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{x: number, y: number, w: number, h: number}} face 範囲。
 * @param {number | number[]} corners 角の丸み。
 * @param {object} top 上の色。
 * @param {object} bottom 下の色。
 * @param {(g: CanvasRenderingContext2D) => void} inside 外形の中だけに描くもの。
 */
function shell(g, face, corners, top, bottom, inside) {
  roundRect(g, face, corners);
  g.fillStyle = gradient(g, face, top, bottom);
  g.fill();
  g.save();
  roundRect(g, face, corners);
  g.clip();
  inside(g);
  g.restore();
  roundRect(g, face, corners);
  g.strokeStyle = "rgba(0,0,0,0.67)";
  g.lineWidth = 1.4;
  g.stroke();
}

/**
 * 四角を塗り、縁を引く。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{x: number, y: number, w: number, h: number}} r 範囲。
 * @param {number | number[]} radius 角の丸み。
 * @param {string | CanvasGradient | null} fill 塗る色（null なら塗らない）。
 * @param {string | null} stroke 縁の色（null なら引かない）。
 * @param {number} [width=1] 縁の太さ。
 */
function box(g, r, radius, fill, stroke, width = 1) {
  roundRect(g, r, radius);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
}

/**
 * 文字を縦に（下から上へ読む向きで）中心 (x, y) に描く（Windows 版の Paint.Vertical）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} s 文字列。
 * @param {number} x 中心の x。
 * @param {number} y 中心の y。
 * @param {number} size 書体の大きさ。
 * @param {object} colour 色。
 */
function vertical(g, s, x, y, size, colour) {
  g.save();
  g.translate(x, y);
  g.rotate(-Math.PI / 2);
  keyText(g, s, { x: -size * 5, y: -size * 0.8, w: size * 10, h: size * 1.6 }, size, colour, false);
  g.restore();
}

/**
 * 桁の目盛り：5 桁ごとに数、間に点（G815 は数の下にも点）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {(col: number) => number} xOf 桁の中心の x（絵の単位）。
 * @param {{y: number, h: number, size: number}} numbers 数の範囲の上と高さ、書体の大きさ（絵の単位）。
 * @param {number} dotY 点の中心の y。
 * @param {number} radius 点の半径。
 * @param {object} colour 色。
 * @param {number | null} [belowY=null] 5 桁ごとの、下の点の中心の y。
 */
function columnScale(g, xOf, numbers, dotY, radius, colour, belowY = null) {
  g.fillStyle = css(colour);
  for (let col = 0; col < 24; col++) {
    const x = xOf(col);
    if (col % 5 === 0) {
      keyText(g, String(col), { x: x - numbers.h, y: numbers.y, w: numbers.h * 2, h: numbers.h }, numbers.size, colour, false);
      if (belowY === null) continue;
      g.fillStyle = css(colour);
      circle(g, x, belowY, radius);
    } else circle(g, x, dotY, radius);
    g.fill();
  }
}

/**
 * E200 系の外観ごとの色：本体の上・下、ロゴの帯、ひだ、右のロゴ。E220 は黒、E200 は灰色（Windows 版の E200Colors）。
 * @param {string} model 外観。
 * @returns {object[]}
 */
const e200Colors = model =>
  ({
    "PC-E200": [rgb(128, 128, 126), rgb(96, 96, 95), rgb(125, 125, 123), rgb(150, 150, 148), rgb(224, 66, 56)],
    "PC-G801": [rgb(114, 114, 113), rgb(86, 86, 86), rgb(112, 112, 111), rgb(132, 132, 131), rgb(226, 226, 222)],
    "PC-G802": [rgb(52, 54, 60), rgb(30, 31, 36), rgb(36, 37, 42), rgb(140, 142, 150), rgb(206, 176, 100)],
    "PC-G811": [rgb(52, 54, 60), rgb(30, 31, 36), rgb(36, 37, 42), rgb(140, 142, 150), rgb(124, 170, 222)],
  })[model] ?? [rgb(56, 59, 68), rgb(32, 33, 39), rgb(44, 46, 54), rgb(150, 154, 164), rgb(204, 172, 142)];

/**
 * PC-E200・G801・G802・G811 か（E200 系で、印字が金色、SHIFT・2ndF がクリーム色、ON・OFF がくぼみに入るもの）。
 * @param {string} model 外観。
 * @returns {boolean}
 */
const goldE200 = model => ["PC-E200", "PC-G801", "PC-G802", "PC-G811"].includes(model);

/**
 * E200 系の本体（外形・ひだ・ロゴの帯・液晶の枠・ガラス・目盛り・行の目印）を描く。PC-E220 の写真の画素で測った
 * （写真は少し斜めなので、外形は四角に直す）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} model 外観。
 */
function drawBodyE200(g, model) {
  const [top, bottom, band, ribs, logo] = e200Colors(model),
    grey = model === "PC-E200" || model === "PC-G801";
  shell(g, P(28, 22, 1317, 608), [L(34), L(46), L(30), L(30)], top, bottom, g => {
    // 上の縁のひだと、その下のロゴの帯。
    const strip = P(108, 30, 1172, 27);
    g.fillStyle = css(mix(band, Black, grey ? 0.12 : 0.3));
    g.fillRect(strip.x, strip.y, strip.w, strip.h);
    const rib = gradient(g, strip, ribs, mix(ribs, Black, grey ? 0.3 : 0.6));
    g.strokeStyle = rib;
    g.lineWidth = L(3.2);
    g.beginPath();
    for (let x = 111; x < 1278; x += 6.3) {
      g.moveTo(X(x), strip.y + L(2));
      g.lineTo(X(x), strip.y + strip.h - L(2));
    }
    g.stroke();
    const logoBand = P(108, 57, 1172, 66);
    g.fillStyle = css(band);
    g.fillRect(logoBand.x, logoBand.y, logoBand.w, logoBand.h);
    const right = logoBand.x + logoBand.w,
      under = logoBand.y + logoBand.h;
    lines(g, rgb(0, 0, 0, 0.67), L(2), [
      [logoBand.x, logoBand.y],
      [right, logoBand.y],
    ]);
    lines(g, rgb(255, 255, 255, 0.27), L(1.4), [
      [logoBand.x, under],
      [right, under],
    ]);
    // 下のケースへの段（ロゴの帯のすぐ下）。
    lines(g, rgb(0, 0, 0, 0.59), L(2.4), [
      [X(28), Y(126)],
      [X(1345), Y(126)],
    ]);
    lines(g, rgb(255, 255, 255, 0.16), L(1.2), [
      [X(28), Y(128.5)],
      [X(1345), Y(128.5)],
    ]);
  });
  // 印字：SHARP、型番、右のロゴ。
  drawSharp(g, ltrb(X(138), Y(80), X(294), Y(101)));
  lettering(g, "POCKET COMPUTER", X(324), X(484), Y(86), Y(97), White, { bold: false });
  lettering(g, model, X(502), X(569), Y(86), Y(97), White, { bold: false });
  if (model === "PC-E200")
    lettering(g, "PROGRAM FILE", X(885), X(1258), Y(78), Y(106.4), logo, { family: Heavy });
  else if (model === "PC-G801") {
    const small = { family: Latin, bold: false };
    lettering(g, "SCIENTIFIC  CALCULATIONS", X(1062.6), X(1224.1), Y(70), Y(77.4), logo, small);
    lettering(g, "BASIC / CASL / TEXT  EDITOR", X(1062.6), X(1224.1), Y(81.4), Y(89), logo, small);
    lettering(g, "MACHINE  LANGUAGE  MONITOR", X(1041.3), X(1224.1), Y(93.4), Y(101), logo, small);
  } else if (model === "PC-G802" || model === "PC-G811")
    lettering(g, "Assembler", X(941), X(1247), Y(76), Y(105), logo, { family: Gothic });
  else lettering(g, "ENGINEER SOFTWARE & ASSEMBLER", X(769), X(1260), Y(79), Y(94), logo, { family: Gothic, bold: false });
  // ガラスのまわりの暗い枠と、その左の 3 つの点。
  box(g, Panel, L(14), "rgb(26,22,24)", "rgba(255,255,255,0.24)", L(1.4));
  for (const y of [222, 248, 275]) {
    const cx = X(67),
      cy = Y(y),
      r = L(4);
    g.fillStyle = "rgb(14,14,16)";
    circle(g, cx, cy, r);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.27)";
    g.lineWidth = L(1);
    g.beginPath();
    g.arc(cx, cy, r, (200 * Math.PI) / 180, (320 * Math.PI) / 180);
    g.stroke();
  }
  drawGlassFrame(g);
  // ガラスの上の桁の目盛り（5 桁ごとに数、間に点）と、4 行の横の目印。
  const markColour = rgb(200, 200, 196);
  columnScale(g, col => X(173 + col * 24.5 + 10.2), { y: Y(164), h: L(14), size: L(13) }, Y(172), L(2), markColour);
  for (let row = 0; row < 4; row++) {
    const y = Y(209 + 27.5 * row);
    lines(g, rgb(200, 200, 196, 0.27), L(1), [
      [X(114), y],
      [X(143), y],
    ]);
    g.fillStyle = css(markColour);
    g.fillRect(X(143), y - L(1.6), L(11), L(3.2));
    g.fillRect(X(772), y - L(1.6), L(11), L(3.2));
  }
  // PC-E200 などの ON と OFF は、いっしょに暗いくぼみに入っている。
  if (goldE200(model)) box(g, P(91, 372, 56, 110), L(6), "rgba(0,0,0,0.27)", "rgba(255,255,255,0.2)", L(1.2));
  // RESET は穴の上に。くぼみの縁（x 147）にも A の印字にもかからない幅に収める。
  keyText(g, "RESET", ltrb(X(148), Y(426), X(191), Y(442)), L(13), Print, false);
}

/**
 * PC-G815 の本体（外形・黒いパネル・ロゴ・GRAPHIC・ガラス・目盛り・すき間・SYSTEM BUS のふた）を描く。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} model 外観（"PC-G815"）。
 */
function drawBodyG815(g, model) {
  shell(g, P(108, 478, 1582, 737), L(16), rgb(132, 136, 142), rgb(106, 110, 116), g => {
    g.strokeStyle = "rgba(0,0,0,0.24)";
    g.lineWidth = L(3);
    g.beginPath();
    for (let x = 125; x < 1680; x += 13) {
      g.moveTo(X(x), Y(478));
      g.lineTo(X(x), Y(484));
    }
    g.stroke();
    lines(g, rgb(255, 255, 255, 0.24), L(2), [
      [X(108), Y(488)],
      [X(1690), Y(488)],
    ]);
  });
  // 黒いパネル：印字、その下の明るい線、ガラス。
  box(g, Panel, [0, L(14), L(14), 0], gradient(g, Panel, rgb(34, 34, 38), rgb(18, 18, 22)), "rgba(0,0,0,0.78)", L(2.4));
  drawSharp(g, ltrb(X(215), Y(575), X(395), Y(605)));
  const plate = rgb(236, 236, 236);
  lettering(g, "POCKET COMPUTER", X(420), X(610), Y(570), Y(586), plate, { bold: false });
  lettering(g, model, X(420), X(497), Y(589), Y(605), plate, { bold: false });
  drawGraphicLogo(g, 722, 560, 256, 32, rgb(240, 244, 244));
  lettering(g, "C-LANGUAGE", X(725), X(875), Y(594), Y(611), White);
  lines(g, rgb(200, 196, 170), L(2.2), [
    [X(135), Y(622)],
    [X(1075), Y(622)],
  ]);
  drawGlassFrame(g);
  columnScale(g, col => X(281 + col * 28.9 + 12), { y: Y(637), h: L(18), size: L(17) }, Y(647), L(2.5), rgb(220, 220, 216), Y(845));
  g.fillStyle = "rgba(0,0,0,0.43)";
  for (let x = 1398; x < 1575; x += 13) g.fillRect(X(x), Y(482), L(6), L(96));
  // SYSTEM BUS のふたは G813（同じ本体）と同じ。
  box(g, P(1631, 748, 63, 415), [L(10), L(4), L(4), L(10)], "rgb(100,104,110)", "rgba(0,0,0,0.59)", L(2));
  vertical(g, "SYSTEM BUS", X(1662), Y(955), L(18), rgb(225, 228, 232));
  vertical(g, "CONTRAST", X(1651), Y(655), L(13), rgb(200, 204, 210));
  const thin = rgb(230, 230, 226);
  g.strokeStyle = css(thin);
  g.lineWidth = L(1.8);
  for (const [bx, by] of [
    [919, 1080],
    [1304, 1143],
    [1494, 1143],
  ])
    g.strokeRect(X(bx), Y(by), L(8), L(10));
  lines(g, thin, L(1.8), [
    [X(1484), Y(798)],
    [X(1484), Y(810)],
    [X(1494), Y(810)],
  ]);
  lines(g, thin, L(1.8), [
    [X(1536), Y(810)],
    [X(1546), Y(810)],
    [X(1546), Y(798)],
  ]);
  keyText(g, "RESET", { x: X(248), y: Y(957), w: L(52), h: L(18) }, L(17), Print, false);
}

/**
 * 本体（外形・上ぶた・右端の部品・左の出っ張り・パネル・ロゴと型番・行の目印・桁の目盛り・ケースの印）を描く。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} model 外観。
 */
function drawBody(g, model) {
  const { top, bottom, panel, end } = bodyColors(model);
  // 左側面：端子のフタ（y 161〜452）。本体より先に描き、本体の縁から外に出た部分だけが見える。
  const side = ltrb(X(86), Y(161), X(98), Y(452));
  roundRect(g, side, L(5));
  g.fillStyle = gradient(g, side, mix(bottom, White, 0.14), mix(bottom, Black, 0.25), true);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.67)";
  g.lineWidth = 1.4;
  g.stroke();
  // 本体：表の面と、x 1070 の段より右の端の部品。
  const face = P(90, 43, 1027, 514),
    corners = [L(34), L(24), L(20), L(26)];
  roundRect(g, face, corners);
  g.fillStyle = gradient(g, face, top, bottom);
  g.fill();
  g.save();
  roundRect(g, face, corners);
  g.clip();
  const endPiece = P(1072, 43, 45, 514);
  g.fillStyle = gradient(g, endPiece, mix(end, White, 0.06), mix(end, Black, 0.2), true);
  g.fillRect(endPiece.x, endPiece.y, endPiece.w, endPiece.h);
  const shine = P(1066, 58, 8, 480);
  g.fillStyle = gradient(g, P(1064, 50, 10, 10), rgb(255, 255, 255, 0.24), rgb(255, 255, 255, 0), true);
  g.fillRect(shine.x, shine.y, shine.w, shine.h);
  const seam = rgb(0, 0, 0, 0.59);
  lines(g, seam, 1, [
    [X(1065), Y(60)],
    [X(1065), Y(540)],
  ]);
  lines(g, seam, 1, [
    [X(1074), Y(210)],
    [X(1117), Y(210)],
  ]);
  lines(g, seam, 1, [
    [X(1074), Y(492)],
    [X(1117), Y(492)],
  ]);
  // 上ぶた：上の明るい帯。パネルの上の溝まで。
  const cover = P(90, 43, 980, 43);
  g.fillStyle = gradient(g, cover, rgb(255, 255, 255, 0.22), rgb(255, 255, 255, 0.055));
  g.fillRect(cover.x, cover.y, cover.w, cover.h);
  lines(g, rgb(0, 0, 0, 0.78), L(3), [
    [Panel.x, Y(85)],
    [X(1064), Y(85)],
  ]);
  lines(g, rgb(255, 255, 255, 0.31), 1, [
    [X(125), Y(45)],
    [X(1040), Y(45)],
  ]);
  g.restore();
  roundRect(g, face, corners);
  g.strokeStyle = "rgba(0,0,0,0.67)";
  g.lineWidth = 1.4;
  g.stroke();
  // 液晶のまわりのパネル：左は四角、右は丸く、暗い縁。
  roundRect(g, Panel, [0, L(16), L(16), 0]);
  g.fillStyle = css(panel);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.86)";
  g.lineWidth = L(2.6);
  g.stroke();
  // 印字は PC-G850V で測った。ほかの型番も同じ字幅で描く。
  drawSharp(g, ltrb(X(160), Y(109.5), X(295), Y(129.5)));
  const plate = "POCKET COMPUTER " + model,
    ratio = inkWidth(g, plate) / inkWidth(g, "POCKET COMPUTER PC-G850V");
  lettering(g, plate, X(312), X(312) + L(205) * ratio, Y(120.5), Y(132), White, { bold: false });
  drawGraphicLogo(g, 532, 97.3, 145.5, 16.6, White);
  lettering(g, "C-LANGUAGE", X(546), X(661.2), Y(119.6), Y(132.9), White);
  drawGlassFrame(g);
  // 文字の各行の横の目印と、ガラスの下の桁の目盛り。
  g.fillStyle = css(Print);
  for (let row = 0; row < 6; row++) {
    const y = Y(156 + 23.3 * row) - L(1.7);
    g.fillRect(X(129), y, L(18), L(3.4));
    g.fillRect(X(690), y, L(18), L(3.4));
  }
  const dotW = DotRegion.w / 144;
  for (let col = 0; col < 24; col++) {
    const x = DotRegion.x + (col * 6 + 2.5) * dotW;
    if (col % 5 === 0) keyText(g, String(col), { x: x - L(14), y: Y(300), w: L(28), h: L(14) }, L(12), Print, false);
    else {
      g.fillStyle = css(Print);
      circle(g, x, Y(307), L(1.7));
      g.fill();
    }
  }
  // ケースの印字：OFF と ON の上の線、カナの印。
  lines(g, Print, L(1.6), [
    [X(957), Y(131)],
    [X(957), Y(117)],
    [X(1003), Y(117)],
  ]);
  const thin = L(1.3);
  lines(g, Print, thin, [
    [X(1000), Y(298)],
    [X(1000), Y(288)],
    [X(1007), Y(288)],
  ]);
  lines(g, Print, thin, [
    [X(1047), Y(296)],
    [X(1054), Y(296)],
    [X(1054), Y(286)],
  ]);
  g.strokeStyle = css(Print);
  g.lineWidth = thin;
  for (const [bx, by] of [
    [866, 508],
    [992, 508],
    [609, 458],
  ])
    g.strokeRect(X(bx), Y(by), L(7), L(8));
  keyText(g, "RESET", { x: X(140), y: Y(468), w: L(56), h: L(15) }, L(13), Print, false);
}

/**
 * ◀ ▶ のキーを囲む「PLAY BACK」の枠。G850 系は ◀ ▼ ▶ のまわりで、▼ は下だけ囲む。E200 系・G815 は上の線が文字のところで切れる。
 * @param {CanvasRenderingContext2D} g 描く先。
 */
function drawTransportFrame(g) {
  const open = (width, left, right, top, bottom, gapLeft, gapRight, text, size) => {
    g.lineCap = "round";
    lines(g, Print, L(width), [
      [X(gapLeft), top],
      [left, top],
      [left, bottom],
      [right, bottom],
      [right, top],
      [X(gapRight), top],
    ]);
    g.lineCap = "butt";
    keyText(g, "PLAY BACK", text, L(size), Print, false);
  };
  if (family === "E200")
    return open(2.2, X(659), X(776), Y(544), Y(600), 668, 767, { x: X(670), y: Y(536), w: X(765) - X(670), h: L(16) }, 15);
  if (family === "G815")
    return open(2.4, X(855), X(998), Y(1094), Y(1162), 866, 988, { x: X(868), y: Y(1084), w: X(986) - X(868), h: L(20) }, 19);
  const pts = [
    [562, 476],
    [615, 476],
    [615, 519],
    [667, 519],
    [667, 476],
    [719, 476],
    [719, 538],
    [562, 538],
  ].map(([x, y]) => [X(x), Y(y)]);
  lines(g, Print, L(2.2), pts, true);
  keyText(g, "PLAY BACK", { x: X(590), y: Y(521), w: L(100), h: L(15) }, L(13), Print, false);
}

// ---- キー --------------------------------------------------------------------------------------
const Gold = rgb(236, 198, 112);
/** キーの面の色（上・下）。 */
const KeyColors = {
  [Style.Basic]: [rgb(196, 226, 222), rgb(146, 190, 186)],
  [Style.Text]: [rgb(186, 230, 230), rgb(128, 192, 194)],
  [Style.Orange]: [rgb(244, 204, 124), rgb(210, 160, 78)],
  [Style.Cls]: [rgb(236, 186, 186), rgb(198, 138, 140)],
  [Style.Number]: [rgb(70, 72, 74), rgb(30, 31, 33)],
};
// E200 系（PC-E220 の写真から）：灰色、緑、青、黒い文字のキー。
KeyColors[Style.Grey] = KeyColors[Style.GreyBoxed] = [rgb(152, 156, 164), rgb(100, 104, 112)];
KeyColors[Style.Green] = [rgb(104, 196, 170), rgb(32, 132, 106)];
KeyColors[Style.Blue] = [rgb(96, 134, 214), rgb(40, 72, 160)];
KeyColors[Style.Black] = [rgb(70, 72, 80), rgb(26, 27, 31)];
const PlainColors = [rgb(84, 86, 90), rgb(40, 41, 44)],
  // カーソルまわりのキー（写真の面の平均は 116,122,124）。
  GreyColors = [rgb(126, 132, 134), rgb(86, 92, 95)];

/**
 * 文字の側の ↵（L 字の形）か。
 * @param {{id: string, x: number}} k キー。
 * @returns {boolean}
 */
const mainReturn = k => family === "G850" && k.id === "ENTER" && k.x < X(740);
/**
 * ↵ キーの上の細い部分の左端。
 * @param {{x: number}} r キーの面。
 * @returns {number}
 */
const returnTopLeft = r => r.x + L(29);
/**
 * 灰色のキーか：文字キー側の ↵、カーソル、「,」「;」、右上の関数キー（色つきの BASIC・TEXT・2ndF・CLS 以外）。
 * @param {object} k キー。
 * @returns {boolean}
 */
const greyKey = k =>
  k.style === Style.Cursor ||
  mainReturn(k) ||
  k.id === "," ||
  k.id === ";" ||
  (k.x > X(740) && k.y + k.h < Y(300) && k.style === 0);

// 写真で測った値（キーの左上からの画素、白い線の中心）：縦棒の左・右・上、横棒の上・下、矢じりの後ろ・上・下、先端。
const MainMark = [38.5, 46.6, 16, 51.6, 59.7, 33.5, 44.75, 66.6, 26, 55.2],
  PadMark = [25.8, 35.2, 12, 52.3, 65.5, 19, 46, 74, 9.2, 59];

/**
 * キーを 1 つ描く（キーの上の印字を含む）。押したときに下がるのはキーだけ。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {object} k キー（keysOf() の要素）。
 * @param {boolean} down 押した絵にするか。
 * @param {boolean} [legends=true] キーの上の印字も描くか（押した絵を重ねるときは描かない）。
 * @param {string} [model=""] 外観（E200 系のキーの色と印字が変わる）。
 */
export function drawKey(g, k, down, legends = true, model = "") {
  const r = { x: k.x, y: k.y + (down ? L(1.6) : 0), w: k.w, h: k.h };
  if (family !== "G850") return drawE200Key(g, k, r, down, legends, model);
  if (k.style === Style.Reset) {
    circle(g, r.x + r.w / 2, r.y + r.h / 2, L(5));
    g.fillStyle = "rgb(8,8,10)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.35)";
    g.lineWidth = 1;
    g.stroke();
    return;
  }
  if (legends) {
    // キーの上：金色か白（BREAK・小文字・DEL）。L 字の ↵ では、上の細い部分の中央に置く。
    const left = mainReturn(k) ? returnTopLeft(k) : k.x,
      legend = ltrb(left - L(16), k.y - L(16.5), k.x + k.w + L(16), k.y - L(2.5));
    keyText(g, k.shift, legend, L(k.shift.length > 3 ? 12.5 : 14), Gold, true);
    keyText(g, k.lower, legend, L(k.lower.length > 3 ? 12.5 : 14), Print, k.lower === "BREAK");
  }
  const radius = L(k.style === Style.Number ? 6 : 5);
  let [upper, lower] = greyKey(k) ? GreyColors : (KeyColors[k.style] ?? PlainColors);
  if (down) {
    upper = mix(upper, Black, 0.25);
    lower = mix(lower, Black, 0.25);
  }
  const shape = () => {
    if (!mainReturn(k)) return roundRect(g, r, radius);
    const xn = returnTopLeft(r),
      ys = r.y + L(46),
      right = r.x + r.w,
      bottom = r.y + r.h;
    roundedPolygon(
      g,
      [
        [xn, r.y],
        [right, r.y],
        [right, bottom],
        [r.x, bottom],
        [r.x, ys],
        [xn, ys],
      ],
      [radius, radius, radius, radius, radius, 0],
    );
  };
  // 下の影、面、黒い縁、上の明るい縁（面の上だけ）。
  g.save();
  g.translate(0, down ? L(1) : L(2.6));
  shape();
  g.fillStyle = "rgba(0,0,0,0.59)";
  g.fill();
  g.restore();
  shape();
  g.fillStyle = gradient(g, r, upper, lower);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.78)";
  g.lineWidth = 1;
  g.stroke();
  lines(g, rgb(255, 255, 255, 0.27), 0.8, [
    [(mainReturn(k) ? returnTopLeft(r) : r.x) + radius, r.y + 1],
    [r.x + r.w - radius, r.y + 1],
  ]);
  if (k.style === Style.Space) return;
  if (k.style === Style.Enter) return drawReturnMark(g, k, r);
  if (k.style === Style.Cursor) return drawArrow(g, k.label, r);
  const slanted =
      (k.label.length === 1 && /[A-Z0-9]/.test(k.label)) ||
      ["π", "nPr", "1/x", "x²", "yˣ∧", "R·CM", "M+"].includes(k.label),
    font = k.label.length >= 4 || k.style === Style.Basic || k.style === Style.Text ? Narrow : Latin,
    size =
      k.style === Style.Number
        ? L(k.label.length > 1 ? 17 : 27)
        : k.label.length === 1
          ? L(21)
          : L(k.label.length > 3 ? 15 : 17),
    coloured = [Style.Basic, Style.Text, Style.Orange, Style.Cls].includes(k.style);
  keyText(g, k.label, r, size, coloured ? rgb(255, 255, 255, 0.92) : rgb(244, 244, 240), true, font, slanted);
}

/**
 * キーの面と影が覆う範囲の道を作る（押したキーを描き直す前に、元のキーを消す範囲）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {{id: string, x: number, y: number, w: number, h: number}} k キー。
 */
export function keyClip(g, k) {
  const shadow = (family === "G850" ? L(2.6) : L(4) * keyScale()) + 2;
  g.beginPath();
  if (!mainReturn(k)) return g.rect(k.x - 1, k.y - 1, k.w + 2, k.h + shadow);
  const xn = returnTopLeft(k),
    ys = k.y + L(46);
  g.rect(xn - 1, k.y - 1, k.x + k.w - xn + 2, ys - k.y + 1);
  g.rect(k.x - 1, ys - 1, k.w + 2, k.y + k.h - ys + shadow);
}

/**
 * ↵ の印：白い線で縁取った矢印。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {object} k キー。
 * @param {{x: number, y: number}} r キーの面。
 */
function drawReturnMark(g, k, r) {
  const [stemL, stemR, top, barTop, barBottom, back, headTop, headBottom, tipX, tipY] = mainReturn(k)
    ? MainMark
    : PadMark;
  const at = (dx, dy) => [r.x + L(dx), r.y + L(dy)];
  lines(
    g,
    rgb(240, 240, 236),
    L(1.9),
    [
      at(stemR, top),
      at(stemR, barBottom),
      at(back, barBottom),
      at(back, headBottom),
      at(tipX, tipY),
      at(back, headTop),
      at(back, barTop),
      at(stemL, barTop),
      at(stemL, top),
    ],
    true,
  );
}

/**
 * カーソルキーの白い三角。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {string} label "▲"・"▼"・"◀"・"▶"。
 * @param {{x: number, y: number, w: number, h: number}} r キーの面。
 */
function drawArrow(g, label, r) {
  const cx = r.x + r.w / 2,
    cy = r.y + r.h / 2,
    w = L(12),
    h = L(9);
  const tri = {
    "▲": [
      [cx, cy - h],
      [cx + w, cy + h],
      [cx - w, cy + h],
    ],
    "▼": [
      [cx - w, cy - h],
      [cx + w, cy - h],
      [cx, cy + h],
    ],
    "◀": [
      [cx - w, cy],
      [cx + h, cy - w * 0.85],
      [cx + h, cy + w * 0.85],
    ],
    "▶": [
      [cx + w, cy],
      [cx - h, cy - w * 0.85],
      [cx - h, cy + w * 0.85],
    ],
  }[label];
  g.fillStyle = "rgb(244,244,240)";
  g.beginPath();
  g.moveTo(...tri[0]);
  g.lineTo(...tri[1]);
  g.lineTo(...tri[2]);
  g.closePath();
  g.fill();
}

// ---- E200 系・G815 のキー ---------------------------------------------------------------------
/** E200 系の、キーの上の印字の色（薄い茶色）。 */
const Tan = rgb(214, 186, 150);
/**
 * 印字やキーの丸みの、写真の縮尺に合わせた倍率（E220 1、G815 1.3）。
 * @returns {number}
 */
const keyScale = () => (family === "G815" ? 1.3 : 1);
/**
 * 枠に入れて印字する名前か（TEXT・ENG・STAT・ASMBL・BASE-n、G815 の C、PC-E200・G801 の CASL）。
 * @param {string} text 印字。
 * @param {string} model 外観。
 * @returns {boolean}
 */
const boxedLegend = (text, model) =>
  ["TEXT", "ENG", "STAT", "ASMBL", "BASE-n"].includes(text) ||
  (text === "C" && family === "G815") ||
  (text === "CASL" && (model === "PC-E200" || model === "PC-G801"));

/**
 * E200 系・G815 のキーを 1 つ描く（キーの上の印字を含む。Windows 版の DrawE200Key）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {object} k キー。
 * @param {{x: number, y: number, w: number, h: number}} r キーの面（押していれば下がる）。
 * @param {boolean} down 押した絵か。
 * @param {boolean} legends キーの上の印字も描くか。
 * @param {string} model 外観。
 */
function drawE200Key(g, k, r, down, legends, model) {
  if (k.style === Style.Reset) {
    circle(g, r.x + r.w / 2, r.y + r.h / 2, L(7));
    g.fillStyle = "rgb(8,8,10)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.27)";
    g.lineWidth = 1;
    g.stroke();
    return;
  }
  const up = keyScale(),
    dark = family === "G815",
    gold = goldE200(model),
    legendColour = dark ? rgb(226, 226, 222) : gold ? rgb(226, 176, 84) : Tan,
    boxColour = dark ? rgb(232, 224, 150) : legendColour;
  if (legends) {
    // キーの上：薄い茶色（モードの名前は枠に入れる）。BREAK・小文字・DEL・− は白。
    const legend = ltrb(k.x - L(14) * up, k.y - L(19) * up, k.x + k.w + L(14) * up, k.y - L(3) * up);
    if (k.shift && boxedLegend(k.shift, model)) {
      const area = ltrb(k.x - L(4) * up, k.y - L(19) * up, k.x + k.w + L(4) * up, k.y - L(3) * up),
        side = k.y + k.h * 0.55;
      g.fillStyle = css({ ...boxColour, a: 190 / 255 });
      g.fillRect(area.x, area.y, area.w, area.h);
      // 枠の左右は、キーの横へ括弧のように下りる。
      lines(g, boxColour, L(1.6), [
        [area.x, side],
        [area.x, area.y],
        [area.x + area.w, area.y],
        [area.x + area.w, side],
      ]);
      keyText(g, k.shift, area, L(15) * up, rgb(60, 52, 44), false);
    } else keyText(g, k.shift, legend, L(k.shift.length > 4 ? 15 : 17) * up, legendColour, false);
    // 漢字（小文字）は小さめに。E200 系の BREAK は少し上（ON・OFF のくぼみの枠の外）。
    const lowerScale = hasKana(k.lower) ? 0.72 : 1,
      lowerArea = k.lower === "BREAK" && family === "E200" ? { ...legend, y: legend.y - L(9) } : legend;
    keyText(g, k.lower, lowerArea, L(k.lower.length > 3 ? 15 : 17) * up * lowerScale, Print, false);
  }
  const radius = L(k.style === Style.Number ? 8 : 6) * up;
  let [upper, lower] =
    KeyColors[
      k.style === Style.Cursor
        ? Style.Grey
        : k.style === Style.Space
          ? Style.Black
          : k.style === Style.Enter
            ? Style.Number
            : k.style
    ] ?? PlainColors;
  // 金色の E200 系の SHIFT・2ndF は薄いクリーム色（写真から）。
  if (k.style === Style.Orange && gold) [upper, lower] = [rgb(252, 242, 196), rgb(222, 204, 146)];
  // PC-E200 の文字キーのまわりのキーは濃い灰色。R·CM・M+ は黒いキーに青い印字。
  if (model === "PC-E200" && [Style.Cursor, Style.Grey, Style.GreyBoxed].includes(k.style))
    [upper, lower] = [rgb(92, 94, 100), rgb(44, 45, 50)];
  if ((model === "PC-E200" || model === "PC-G801") && k.style === Style.Blue) [upper, lower] = KeyColors[Style.Number];
  // PC-G815 のキーはどれも暗い色で、名前だけに色がある。
  if (dark && ![Style.Number, Style.Black, Style.Enter].includes(k.style)) [upper, lower] = [rgb(84, 86, 92), rgb(34, 35, 39)];
  if (down) {
    upper = mix(upper, Black, 0.25);
    lower = mix(lower, Black, 0.25);
  }
  // 下の影、面、黒い縁、上の明るい縁。
  g.save();
  g.translate(0, (down ? L(1.5) : L(4)) * up);
  roundRect(g, r, radius);
  g.fillStyle = "rgba(0,0,0,0.67)";
  g.fill();
  g.restore();
  roundRect(g, r, radius);
  g.fillStyle = gradient(g, r, upper, lower);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.78)";
  g.lineWidth = 1;
  g.stroke();
  lines(g, rgb(255, 255, 255, 0.31), 0.8, [
    [r.x + radius, r.y + 1],
    [r.x + r.w - radius, r.y + 1],
  ]);
  if (k.style === Style.Enter) return drawE200Return(g, k, r);
  if (dark && [Style.Orange, Style.Cls, Style.Green].includes(k.style)) {
    // SHIFT・2ndF は黄色、CLS は赤、BASIC・TEXT はエメラルドグリーン（写真から）。
    const name = { [Style.Orange]: rgb(240, 222, 96), [Style.Cls]: rgb(242, 112, 124) }[k.style] ?? rgb(52, 196, 140);
    return keyText(g, k.label, r, L(k.label.length > 4 ? 21 : 20) * up, name, true, Narrow);
  }
  if (k.style === Style.Orange && gold)
    return keyText(g, k.label, r, L(k.label.length > 4 ? 19 : 18), rgb(40, 34, 24), true, Narrow);
  if (k.style === Style.Cursor) return drawArrow(g, k.label, r);
  const ink = k.style === Style.Orange ? rgb(70, 56, 40) : k.style === Style.Blue ? rgb(132, 178, 246) : rgb(246, 246, 242),
    n = k.label.length,
    size =
      (k.style === Style.Number || k.style === Style.Blue
        ? L(n > 2 ? 22 : n > 1 ? 25 : 32)
        : n === 1
          ? L(k.style === Style.Black ? 26 : 24)
          : L(n > 3 ? 19 : 21)) * up,
    slanted = ["n!", "yˣ", "x²", "nPr", "π", "yˣ∧", "1/x"].includes(k.label);
  keyText(g, k.label, r, size, ink, true, n >= 4 ? Narrow : Latin, slanted);
}

/**
 * E200 系・G815 の ↵ キーの印：E220 は上に (=)、下に ↵。ほかは ↵ だけ（G850 のテンキーの ↵ の割合で、場所に合わせる）。
 * @param {CanvasRenderingContext2D} g 描く先。
 * @param {object} k キー。
 * @param {{x: number, y: number, w: number, h: number}} r キーの面。
 */
function drawE200Return(g, k, r) {
  let mark = r;
  if (k.label === "(=)") {
    keyText(g, "(=)", { x: r.x, y: r.y + r.h * 0.06, w: r.w, h: r.h * 0.22 }, L(19), rgb(246, 246, 242), true);
    mark = ltrb(r.x, r.y + r.h * 0.25, r.x + r.w, r.y + r.h);
  }
  const [stemL, stemR, top, barTop, barBottom, back, headTop, headBottom, tipX, tipY] = PadMark,
    at = (dx, dy) => [mark.x + (dx / 48) * mark.w, mark.y + (dy / 83) * mark.h];
  lines(
    g,
    rgb(240, 240, 236),
    L(family === "G815" ? 3.1 : 2.6),
    [
      at(stemR, top),
      at(stemR, barBottom),
      at(back, barBottom),
      at(back, headBottom),
      at(tipX, tipY),
      at(back, headTop),
      at(back, barTop),
      at(stemL, barTop),
      at(stemL, top),
    ],
    true,
  );
}

// ---- 液晶（ドットは lcd.js） -------------------------------------------------------------------
/**
 * ガラスの角の丸み（G815 は大きめ）。
 * @returns {number}
 */
const glassRadius = () => L(family === "G815" ? 5 : 3);

/**
 * ガラスのまわりの細い縁（パネルの上で、ガラスの外側に見える分）。
 * @param {CanvasRenderingContext2D} g 描く先。
 */
function drawGlassFrame(g) {
  roundRect(g, LcdRegion, glassRadius());
  g.strokeStyle = "rgba(0,0,0,0.43)";
  g.lineWidth = 1;
  g.stroke();
}

/**
 * 液晶のガラス（地の色）を描く。
 * @param {CanvasRenderingContext2D} g 描く先（ケースの絵の単位）。
 */
export function drawGlass(g) {
  roundRect(g, LcdRegion, glassRadius());
  g.fillStyle = gradient(g, LcdRegion, GlassTop, GlassBottom);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.43)";
  g.lineWidth = 1;
  g.stroke();
}

/**
 * 表示シンボルを描く。点いているものは Ink、消えているものは Ghost で描く。
 * BATT・M は塗った四角に名前を抜く（BATT は電池の形で、左に端子がつく）。
 * @param {CanvasRenderingContext2D} g 描く先（ケースの絵の単位）。
 * @param {number} bits 表示シンボルの点灯ビット（Core.symbols()）。
 */
export function drawSymbols(g, bits) {
  const cap = LegendCap;
  for (const s of Legends) {
    const colour = (bits >>> s.bit) & 1 ? Ink : Ghost,
      top = s.middle - cap / 2,
      bottom = s.middle + cap / 2;
    if (!s.boxed) {
      lettering(g, s.name, s.left, s.right, top, bottom, colour, { bold: false });
      continue;
    }
    const left = s.left - cap * 0.3,
      height = cap * 1.7;
    g.fillStyle = css(colour);
    g.fillRect(left, s.middle - height / 2, s.right - s.left + cap * 0.6, height);
    if (s.name === "BATT") g.fillRect(left - height * 0.1, s.middle - height * 0.2, height * 0.1 + 0.5, height * 0.4);
    lettering(g, s.name, s.left, s.right, top, bottom, Glass, { bold: false });
  }
}
