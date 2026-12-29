// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の行の入力：BASIC のプロンプトと INPUT。
//
// 打った文字は画面の文字（24 × 6）にそのまま入り、行は start から end の前までになる。上へ送られて見えなくなった
// 分は pre に持つ。初めのキーが来るまでは、印（「>」や INPUT の文字列）だけを出して待つ。カーソルは「_」。
import { ms } from "./cpu.js";
import { MonitorKeys } from "./monitor.js";
import { Columns, Rows } from "./screen.js";

const Cells = Columns * Rows;
/** 1 行の文字数の上限。 */
const MostLine = 254;
/** 文字の上のカーソルの点滅の半周期（純正で約 0.4 秒）。 */
const BlinkCycles = ms(400);
/** キーの後、初めに四角を出すまで（純正で 0.30〜0.35 秒の間）。 */
const FirstDark = ms(420);
/** 文字の上のカーソル：5 × 7 の黒い四角（純正で見た形）。 */
const Block = [0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0];
/** 答えに続けて打てる、演算の記号。 */
const Operators = [..."+-*/^"].map(c => c.charCodeAt(0));

/**
 * 行の入力の結果。
 * @typedef {{text: string} | {key: string, shift: boolean}} Result text：打った行。key：入力の外の操作のキー。
 */

/** 行の入力。 */
export class Editor {
  /** @param {import("./basic.js").Basic} basic */
  constructor(basic) {
    this.basic = basic;
    this.m = basic.m;
    this.start = this.end = 0;
    this.pos = Cells;
    this.pre = "";
    this.insert = false;
    /** "mark"：印を出して初めのキーを待つ、"edit"：入力中。 */
    this.phase = "";
  }

  // ---- 画面の位置 ------------------------------------------------------------------------------
  cell(i, code) {
    this.m.screen.put(i % Columns, Math.floor(i / Columns), code);
  }
  /** 出力の位置（一番下の行の下で待っていれば 144）。 */
  get here() {
    const { screen } = this.m;
    return Math.min(screen.y * Columns + screen.x, Cells);
  }
  /** 出力の位置を i にする（144 なら一番下の行の下）。 */
  moveTo(i) {
    const row = Math.min(Math.floor(i / Columns), Rows);
    this.m.screen.move(i - row * Columns, row);
  }
  /** 打ってある文字。 */
  get text() {
    let s = this.pre;
    for (let i = this.start; i < this.end; i++) s += String.fromCharCode(this.m.screen.at(i));
    return s;
  }

  // ---- 文字を入れる、消す ----------------------------------------------------------------------
  /** 今の出力の位置から、空の入力を始める。 */
  open() {
    this.m.screen.settle();
    this.insert = false;
    this.pre = "";
    this.phase = "edit";
    this.start = this.end = this.pos = this.here;
  }
  /** 印を消して、そこから入力を始める。 */
  begin() {
    for (let i = this.start; i < this.end; i++) this.cell(i, 0x20);
    this.moveTo(this.start);
    this.open();
  }
  /** 打った文字を、すべて消す。 */
  erase() {
    for (let i = this.start; i < this.end; i++) this.cell(i, 0x20);
    this.pre = "";
    this.end = this.pos = this.start;
  }
  /** 画面を 1 行送って、入力の下に場所を作る。 @returns {boolean} 送れたか。 */
  scroll() {
    const { screen } = this.m;
    if (this.pos < Columns) return false; // カーソルの段は、画面の外へ送らない
    if (this.start < Columns) {
      if (this.pre.length + Columns > MostLine) return false;
      for (let i = this.start; i < Columns; i++) this.pre += String.fromCharCode(screen.at(i));
      this.start = Columns;
    }
    screen.scrollUp();
    this.start -= Columns;
    this.pos -= Columns;
    this.end -= Columns;
    return true;
  }
  /** カーソルの所に 1 文字入れる。 */
  put(code) {
    const length = this.end - this.start + this.pre.length;
    if ((this.insert || this.pos >= this.end) && length >= MostLine) return;
    if ((this.insert || this.pos >= this.end) && this.end >= Cells && !this.scroll()) return;
    if (this.insert && this.pos < this.end) {
      for (let i = this.end; i > this.pos; i--) this.cell(i, this.m.screen.at(i - 1));
      this.end++;
    }
    this.cell(this.pos, code);
    this.pos++;
    if (this.pos > this.end) this.end = this.pos;
    if (this.pos >= Cells) this.scroll();
  }
  /** 文字列を入れる。 */
  putText(text) {
    for (let i = 0; i < text.length; i++) this.put(text.charCodeAt(i));
  }
  /** カーソルの所の文字を消して詰める。 */
  remove() {
    if (this.pos >= this.end) return;
    for (let i = this.pos; i < this.end - 1; i++) this.cell(i, this.m.screen.at(i + 1));
    this.end--;
    this.cell(this.end, 0x20);
  }

  // ---- カーソル --------------------------------------------------------------------------------
  /** カーソルを描く。行の終わりでは点滅しない「_」、文字の上では四角と文字をくり返す（純正と同じ）。 */
  showCursor(lit) {
    const { pos, m } = this;
    if (pos >= Cells) return;
    const col = pos % Columns,
      row = Math.floor(pos / Columns);
    if (pos >= this.end) m.screen.drawGlyph(col, row, m.screen.glyph(0x5f));
    else if (lit) m.screen.drawGlyph(col, row, Block);
    else m.screen.redraw(pos);
  }
  /** カーソルを出して 1 キー待つ。 */
  *key() {
    const { keys } = this.m;
    let drawn = null;
    const from = this.m.cycles;
    const key = yield* keys.get({
      brk: true,
      idle: () => {
        const t = this.m.cycles - from,
          lit = t >= FirstDark && Math.floor((t - FirstDark) / BlinkCycles) % 2 === 0;
        if (lit === drawn) return;
        drawn = lit;
        this.showCursor(lit);
      },
    });
    if (this.pos < Cells) this.m.screen.redraw(this.pos);
    return key;
  }

  // ---- 行を 1 つ読む ---------------------------------------------------------------------------
  /**
   * 今の行の左端に印を出して、初めのキーを待つことにする。
   * @param {string} text @param {boolean} [here] 行の途中でも、今の位置に出す（INPUT。純正と同じ）。
   */
  mark(text, here = false) {
    const { screen } = this.m;
    if (screen.x && !here) screen.newline();
    screen.settle();
    // 印が画面の下に入りきらなければ、入りきるまで送る（純正と同じ）
    let start = this.here;
    for (; start + text.length > Cells && start >= Columns; start -= Columns) screen.scrollUp();
    this.moveTo(start);
    this.start = start;
    for (let i = 0; i < text.length; i++) this.cell(this.start + i, text.charCodeAt(i));
    this.end = this.start + text.length;
    this.pos = Cells;
    this.phase = "mark";
  }
  /** 印を出さずに待つ（一番下の行の下で待っていても、初めのキーまで画面を送らない）。 */
  noMark() {
    const { screen } = this.m;
    if (screen.x) screen.newline();
    this.start = this.end = this.here;
    this.pos = Cells;
    this.pre = "";
    this.phase = "mark";
  }
  /**
   * 行を読む。
   * @param {{input?: boolean, monitor?: boolean}} [mode] input：INPUT の入力（操作のキーは返さない）。
   *   monitor：モニタの行（ON/BRK は何もせず、操作のキーは CLS と BASIC だけ返す。純正と同じ）。
   * @returns {Generator<unknown, Result>}
   */
  *read(mode = {}) {
    for (;;) {
      const key = yield* this.key();
      const result = this.dispatch(key, mode);
      this.basic.chain = false;
      if (result) {
        this.phase = "";
        this.pos = Cells;
        return result;
      }
    }
  }
  /** INPUT：印（文字列か「?」）を出して読む。 @param {string} prompt @param {boolean} keep 印を残して、その後ろに打つか。 */
  *input(prompt, keep) {
    if (keep) {
      this.m.screen.print(prompt);
      this.open();
    } else this.mark(prompt, true);
    const got = yield* this.read({ input: true }); // INPUT では、打った行か BREAK だけが返る
    return "text" in got ? got.text : null;
  }
  /** キーの働き。 @returns {Result | null} 入力を終えるなら結果。 */
  dispatch(key, { input = false, monitor = false } = {}) {
    if ("ch" in key) {
      if (this.phase === "mark" && monitor) {
        // モニタの「*」は残して、その後ろに打つ
        this.moveTo(this.end);
        this.open();
      } else if (this.phase === "mark") {
        this.begin();
        // 答えのすぐ後の演算の記号は、答えに続けて計算する（純正と同じ）
        if (this.basic.chain && Operators.includes(key.ch)) this.putText(this.basic.answerText());
      }
      this.put(key.ch);
      return null;
    }
    switch (key.key) {
      case "ENTER":
        return this.enter(input);
      case "BS":
        if (key.shift) this.remove();
        else if (this.pos > this.start) {
          this.pos--;
          this.remove();
        }
        return null;
      case "LEFT":
        if (this.phase === "edit" && this.pos > this.start) this.pos--;
        return null;
      case "RIGHT":
        if (this.phase === "edit" && this.pos < this.end) this.pos++;
        return null;
      case "INS":
        if (this.phase === "edit") this.insert = !this.insert;
        return null;
      case "ANS":
        if (monitor) return null;
        if (this.phase === "mark") this.begin();
        this.putText(this.basic.answerText());
        return null;
      case "CLS":
        if (input) {
          this.erase();
          return null;
        }
        return key;
      case "BREAK":
        if (monitor) return null;
        if (!input) this.erase();
        this.moveTo(this.end);
        return key;
      default:
        return input || (monitor && !MonitorKeys.has(key.key)) ? null : key;
    }
  }
  /** 打ち終えた行を、LIST の形で出し直す（純正は、直接実行の行をそうして出す）。 @param {string} text */
  redisplay(text) {
    const { screen } = this.m;
    if (this.pre || this.start >= Cells) return;
    for (let i = this.start; i < Math.min(this.end, Cells); i++) this.cell(i, 0x20);
    this.moveTo(this.start);
    screen.print(text);
    if (screen.x) screen.newline();
  }
  /** ENTER：打った行を返す。 @param {boolean} [input] INPUT の入力か。 */
  enter(input = false) {
    const { screen } = this.m,
      { text } = this;
    this.moveTo(this.end);
    if (this.phase === "mark") {
      // 何も打たずに ENTER：印（INPUT の「?」、プロンプトの「>」）を残して次の行へ。印のないプロンプトはその場（純正と同じ）
      if (!input && this.end === this.start) this.moveTo(this.start);
      else if (screen.x) screen.newline();
      return { text: "" };
    }
    if (screen.x || this.end === this.start) screen.newline();
    this.lastRow = Math.floor(this.start / Columns);
    return { text };
  }
}
