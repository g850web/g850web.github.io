// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の、点と線の文：PSET、PRESET、LINE、CIRCLE、PAINT、GCURSOR、GPRINT（書き方は説明書のもの）。
import { BasicError, Fault, syntax } from "./errors.js";
import { ms } from "./cpu.js";
import { toInt, toNumber } from "./num.js";
import { Dot, DotColumns, DotRows } from "./screen.js";

const Comma = 0x2c,
  Semicolon = 0x3b,
  Minus = 0x2d;
const Solid = 0xffff;
// 描く時間（ミリ秒）。純正 ROM で、同じ文をくり返した時間から合わせた。
/** 線 1 本の始めの時間と、1 点進む時間、そのうち点を描く（模様のビットが 1 の）ときに足す時間。 */
const LineTime = 1.8,
  StepTime = 0.154,
  PlotTime = 0.237;
/** CIRCLE は、比率と角度によらず、半径だけで決まる。 */
const CircleTime = 365,
  CircleStep = 24.5;
/** CIRCLE の待ちの間、ON/BRK を見る間隔。 */
const BreakCheck = ms(10);
/** PAINT は、塗る範囲の点の数と段の数で決まる（模様によらない）。 */
const PaintTime = 426,
  PaintDot = 0.424,
  PaintRow = 0.3;

/** 「(x,y)」。 */
function point(b) {
  const [x, y] = b.expr.pair().map(v => toInt(v, -32768, 32767));
  return { x, y };
}
/** 1 文字の指定（S、R、X、B、BF）。後ろに名前が続けば変数なので、読まない。 @returns {string} なければ空。 */
function letters(b, choices) {
  const { expr } = b;
  expr.peek();
  return (
    choices.find(word => {
      const isName = /[A-Z0-9$]/.test(String.fromCharCode(expr.byte(b.pos + word.length)));
      if (isName || [...word].some((c, i) => expr.byte(b.pos + i) !== c.charCodeAt(0))) return false;
      b.pos += word.length;
      return true;
    }) ?? ""
  );
}
const Modes = { S: Dot.Set, R: Dot.Clear, X: Dot.Invert };
/** 後ろが文の終わりか「,」の、文字の指定。式の始めなら読まない。 */
function option(b, choices) {
  const { pos } = b,
    word = letters(b, choices);
  if (b.atEnd() || b.expr.peek() === Comma) return word;
  b.pos = pos;
  return "";
}

/** PSET (x,y)[,X]、PRESET (x,y)。 */
export function* pset(b, mode) {
  const { x, y } = point(b);
  if (mode === Dot.Set && b.expr.accept(Comma)) mode = Modes[option(b, ["S", "R", "X"])] ?? syntax();
  b.m.screen.plot(x, y, mode);
  b.dot = { x, y };
  yield* b.afterOutput();
}

/** 線を描く（模様のビットは上から順に使い、16 点でくり返す）。 @returns {number} 点を描いた時間（ミリ秒）。 */
function drawLine(screen, x0, y0, x1, y1, mode, pattern, skipFirst = false) {
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0),
    sx = Math.sign(x1 - x0),
    sy = Math.sign(y1 - y0);
  let err = dx + dy,
    n = 0,
    plotted = 0;
  for (let first = true; ; first = false) {
    if (!(first && skipFirst)) {
      if (pattern & (0x8000 >> (n & 15))) {
        screen.plot(x0, y0, mode);
        plotted++;
      }
      n++;
    }
    if (x0 === x1 && y0 === y1) return n * StepTime + plotted * PlotTime;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
    if (n > 70000) return n * StepTime + plotted * PlotTime; // 画面の外の、とても長い線
  }
}

/** LINE [(x,y)]-(x,y)[,S|R|X][,模様][,B|BF]。 */
export function* line(b) {
  const { expr, m } = b,
    from = expr.peek() === 0x28 ? point(b) : b.dot;
  expr.expect(Minus);
  const to = point(b);
  let mode = Dot.Set,
    pattern = Solid,
    box = "",
    more = expr.accept(Comma);
  const word = more && option(b, ["S", "R", "X"]);
  if (word) {
    mode = Modes[word];
    more = expr.accept(Comma);
  }
  if (more && !(box = option(b, ["BF", "B"]))) {
    pattern = expr.integer(0, 0xffff);
    if (expr.accept(Comma)) box = option(b, ["BF", "B"]) || syntax();
  }
  const { screen } = m;
  let time = LineTime;
  if (box === "BF") {
    // 時間は四角の全部の点で数え、描くのは画面の中だけ（画面の外まで、とても大きな四角をなぞらない）
    const [x0, x1] = [from.x, to.x].sort((p, q) => p - q),
      [y0, y1] = [from.y, to.y].sort((p, q) => p - q);
    time += (y1 - y0 + 1) * (x1 - x0 + 1) * (StepTime + PlotTime);
    for (let y = Math.max(y0, 0); y <= Math.min(y1, DotRows - 1); y++)
      for (let x = Math.max(x0, 0); x <= Math.min(x1, DotColumns - 1); x++) screen.plot(x, y, mode);
  } else if (box) {
    time += 3 * LineTime;
    time += drawLine(screen, from.x, from.y, to.x, from.y, mode, pattern);
    time += drawLine(screen, to.x, from.y, to.x, to.y, mode, pattern, true);
    time += drawLine(screen, to.x, to.y, from.x, to.y, mode, pattern, true);
    if (from.y !== to.y) time += drawLine(screen, from.x, to.y, from.x, from.y, mode, pattern, true);
  } else time += drawLine(screen, from.x, from.y, to.x, to.y, mode, pattern);
  b.dot = to;
  b.cost += ms(time);
  yield* b.afterOutput();
}

/**
 * CIRCLE (x,y),半径[,始めの角度,終わりの角度,比率[,S|R|X][,模様]]。角度は度で、負なら中心への線も描く。
 * 比率は縦 ÷ 横。
 */
export function* circle(b) {
  const { expr, m } = b,
    center = point(b);
  expr.expect(Comma);
  const radius = expr.integer(1, 32767);
  let start = 0,
    end = 360,
    ratio = 1,
    mode = Dot.Set,
    pattern = Solid;
  if (expr.accept(Comma)) {
    start = expr.integer(-360, 360);
    expr.expect(Comma);
    end = expr.integer(-360, 360);
    expr.expect(Comma);
    ratio = toNumber(expr.number());
    if (expr.accept(Comma)) {
      const word = option(b, ["S", "R", "X"]);
      if (word) mode = Modes[word];
      if (!word || expr.accept(Comma)) pattern = expr.integer(0, 0xffff);
    }
  }
  // 比率は縦だけに掛かる（実機で、比率 2 は縦に 2 倍、0.5 は縦に半分）。
  const rx = radius,
    ry = radius * ratio;
  // 比率は正で、円が座標の範囲（−32768〜32767）に収まること（実機で確かめた。外れれば ERROR 33）
  if (!(ratio > 0) || center.x - rx < -32768 || center.x + rx > 32767 || center.y - ry < -32768 || center.y + ry > 32767)
    throw new BasicError(Fault.OutOfRange);
  const
    at = deg => ({
      x: Math.round(center.x + rx * Math.cos((deg * Math.PI) / 180)),
      y: Math.round(center.y - ry * Math.sin((deg * Math.PI) / 180)),
    });
  const a0 = Math.abs(start),
    a1 = Math.abs(end) <= a0 && !(a0 === 0 && Math.abs(end) === 0) ? Math.abs(end) + 360 : Math.abs(end),
    { screen, keys } = m;
  // 純正は時間をかけて点を求め、最後にまとめて描く。その間に ON/BRK を押すと、何も描かずに止まり、CONT は次の文から（実機で確かめた）
  yield Math.max(1, Math.round(b.cost));
  b.cost = 0;
  for (let left = ms(CircleTime + CircleStep * radius); left > 0; left -= BreakCheck) {
    if (b.running && keys.takeBreak()) b.interrupt();
    yield Math.max(1, Math.round(Math.min(left, BreakCheck)));
  }
  let count = 0;
  for (const [x, y] of ellipse(rx, ry, a0, a1)) {
    if (pattern & (0x8000 >> (count & 15))) screen.plot(center.x + x, center.y + y, mode);
    count++;
  }
  if (start < 0) drawLine(screen, center.x, center.y, at(a0).x, at(a0).y, mode, Solid);
  if (end < 0) drawLine(screen, center.x, center.y, at(a1).x, at(a1).y, mode, Solid);
  yield* b.afterOutput();
}
/**
 * 楕円の点（中心から）を、始めの角度から反時計回りに並べる。列ごとに y = 縦の半径 × √(1 − (x/横の半径)²) を丸め、
 * となりの列との間を縦につなぐ（実機の絵と点まで合う）。
 */
function ellipse(rx, ry, a0, a1) {
  const width = Math.round(rx),
    rowOf = x => Math.round(ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))),
    quarter = [];
  for (let x = 0, last = rowOf(0) + 1; x <= width; x++) {
    const y = rowOf(x);
    for (let v = y; v < Math.max(y + 1, last); v++) quarter.push([x, v]);
    last = y;
  }
  const seen = new Set(),
    points = [];
  for (const [x, y] of quarter)
    for (const [px, py] of [[x, y], [-x, y], [x, -y], [-x, -y]]) {
      const key = `${px},${py}`;
      if (seen.has(key)) continue;
      seen.add(key);
      let deg = (Math.atan2(-py / (ry || 1), px / (rx || 1)) * 180) / Math.PI;
      while (deg < a0) deg += 360;
      while (deg >= a0 + 360) deg -= 360;
      if (deg <= a1) points.push({ px, py, deg });
    }
  return points.sort((p, q) => p.deg - q.deg).map(p => [p.px, p.py]);
}

/** PAINT の模様 1〜6（画面の座標に固定。実機の絵から）。 */
const Patterns = [
  null,
  (x, y) => y % 2 === 0,
  x => x % 2 === 0,
  (x, y) => (x + y) % 4 === 0,
  (x, y) => (x - y + 48) % 4 === 0,
  (x, y) => (x + y) % 2 === 0,
  () => true,
];
/** PAINT (x,y),模様：点の消えている所を、囲まれた範囲だけ模様で塗る（模様は省けない）。 */
export function* paint(b) {
  const { expr, m } = b,
    { x, y } = point(b);
  expr.expect(Comma);
  const lit = Patterns[expr.integer(1, 6)],
    { screen } = m;
  if (x < 0 || x >= DotColumns || y < 0 || y >= DotRows) return;
  if (screen.point(x, y) !== 0) {
    b.cost += ms(PaintTime); // 点いている所から塗っても、純正 ROM は同じだけ待つ
    return;
  }
  const seen = new Uint8Array(DotColumns * DotRows),
    stack = [[x, y]],
    rowUsed = new Uint8Array(DotRows);
  let count = 0,
    rows = 0;
  while (stack.length) {
    const [px, py] = stack.pop();
    if (seen[py * DotColumns + px] || screen.point(px, py) !== 0) continue;
    seen[py * DotColumns + px] = 1;
    if (lit(px, py)) screen.plot(px, py, Dot.Set);
    count++;
    if (!rowUsed[py]) rows += rowUsed[py] = 1;
    for (const [nx, ny] of [
      [px + 1, py],
      [px - 1, py],
      [px, py + 1],
      [px, py - 1],
    ])
      if (nx >= 0 && nx < DotColumns && ny >= 0 && ny < DotRows) stack.push([nx, ny]);
  }
  b.cost += ms(PaintTime + PaintDot * (count - count / rows) + PaintRow * rows);
  yield* b.afterOutput();
}

/** GCURSOR (x,y)。 */
export function gcursor(b) {
  b.dot = point(b);
}

/** GPRINT 式|"16 進"[;…]：点の列を、GCURSOR の位置（下の端が y）から右へ描く。 */
export function* gprint(b) {
  const { expr, m, dot } = b;
  const column = bits => {
    m.screen.column(dot.x++, dot.y - 7, bits, 0);
    b.cost += ms(0.3);
  };
  while (!b.atEnd()) {
    const v = expr.logic();
    if (typeof v === "string")
      for (const pair of v.match(/../gs) ?? []) {
        if (!/^[0-9A-F]{2}$/i.test(pair)) syntax();
        column(parseInt(pair, 16));
      }
    else column(toInt(expr.plain(v), 0, 255));
    if (!expr.accept(Semicolon) && !expr.accept(Comma) && !b.atEnd()) syntax();
  }
  yield* b.afterOutput();
}
