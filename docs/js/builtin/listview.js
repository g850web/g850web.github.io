// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の LIST の表示（PRO モード）：今の行を一番上の行に出し、下を続きの行で埋める。↑ ↓ で今の行を移す。
// 行は「行番号:中身」で、続きの段は 2 桁下げる（純正の ROM の LIST で見た形）。
//
// ← → で直す形（「行番号 中身」）に出し直し、画面の上でカーソルを動かして直す（純正で見た動き）。
// ↑ ↓ は段を 1 つ動き、ENTER はカーソルのある行を入れて、次の段の左端へ移る。そこに行がなければ空の段で待つ。
import { Columns, Rows } from "./screen.js";

const Indent = "  ";
/** 続きの段の文字数。 */
const Wide = Columns - Indent.length;
/** 直す行の文字数の上限（行番号と空白を含む）。 */
const MostText = 254 + 6;

/** 文字列を段に分ける（続きの段は字下げする）。 @returns {string[]} */
function split(text) {
  const out = [text.slice(0, Columns)];
  for (let rest = text.slice(Columns); rest; rest = rest.slice(Wide)) out.push(Indent + rest.slice(0, Wide));
  return out;
}

/**
 * 画面に出ている行の場所と、その行の文字（画面の下にはみ出した所も持つ）。
 * @typedef {{row: number, rows: number, text: string}} Place
 */

/** LIST の表示。 */
export class ListView {
  /** @param {import("./basic.js").Basic} basic */
  constructor(basic) {
    this.basic = basic;
    this.m = basic.m;
    /** 今の行の行番号（なければ null）と、画面に出しているか。 */
    this.current = null;
    this.shown = false;
    /** @type {Place[]} 画面に出ている行（上から）。 */
    this.places = [];
    /**
     * 直している間のカーソルの段と桁（直していなければ null）。行の中を動いたときは、その行と何文字目かも持つ
     * （24 文字ちょうどの行の終わりは、次の段の行と同じマスになるため）。
     * @type {{row: number, col: number, place?: Place, index?: number} | null}
     */
    this.cursor = null;
  }
  /** 行の LIST の形（字下げの前）。 @param {number} at 行の番地。 @param {boolean} [edit] 直す形。 */
  plain(at, edit = false) {
    const { program } = this.basic;
    return `${program.number(at)}${edit ? " " : ":"}${program.listing(at)}`;
  }
  /** 画面を 1 段送る（出ている行の場所もずらす）。 */
  scroll() {
    this.m.screen.scrollUp();
    for (const place of this.places) place.row--;
    this.places = this.places.filter(place => place.row + place.rows > 0);
  }
  /** 行の文字を段 row から出し（画面の下を越えれば送る）、場所を覚える。 @param {string} text @returns {Place} */
  place(row, text) {
    const { screen } = this.m,
      rows = split(text);
    while (row + rows.length > Rows && row > 0) {
      this.scroll();
      row--;
    }
    rows.forEach((text, i) => {
      if (row + i >= Rows) return;
      screen.clearRow(row + i);
      for (let c = 0; c < text.length; c++) screen.put(c, row + i, text.charCodeAt(c));
    });
    const place = { row, rows: rows.length, text };
    this.places = this.places.filter(p => p.row + p.rows <= row || p.row >= row + place.rows);
    this.places.push(place);
    this.places.sort((p, q) => p.row - q.row);
    return place;
  }
  /** 画面を消し、行 at を一番上に、続きの行をその下に出す。 @param {boolean} [edit] 直す形。 */
  show(at, edit = false) {
    const { program } = this.basic,
      { screen } = this.m;
    screen.clear();
    this.places = [];
    this.current = program.number(at);
    let row = 0;
    for (let line = at; row < Rows && !program.atEnd(line); line = program.next(line)) {
      const text = this.plain(line, edit),
        count = split(text).length;
      if (row && row + count > Rows) break;
      row = this.place(row, text).row + count;
    }
    screen.move(0, Math.min(row, Rows));
    this.shown = true;
  }
  /** 入れた行を、打った段に出し直す。 @param {number} row @param {number} at */
  stored(row, at) {
    const { screen } = this.m,
      { row: top, rows } = this.place(row, this.plain(at)),
      end = Math.min(top + rows, Rows);
    for (let r = end; r < Rows && r <= screen.y; r++) screen.clearRow(r);
    screen.move(0, end);
    this.current = this.basic.program.number(at);
    this.shown = true;
  }
  /** 直す形で入れた行を、その場に出し直す（ENTER の後で、カーソルはその次の段）。 @param {number} at */
  restored(at) {
    const p = this.placeAt(this.cursor.row - 1);
    if (!p) return;
    const place = this.redraw(p, this.plain(at, true));
    this.cursor = { row: place.row + place.rows, col: 0 };
    this.m.screen.move(0, Math.min(this.cursor.row, Rows));
  }
  /** 今の行の番地（なくなっていれば null）。 */
  get at() {
    const { program } = this.basic;
    if (this.current === null) return null;
    const at = program.find(this.current);
    return program.atEnd(at) || program.number(at) !== this.current ? null : at;
  }
  /** ↓：次の行（今の行がなければ最初の行。最後の行なら何もしない）。 */
  down() {
    const { program } = this.basic;
    if (program.empty) return;
    const at = this.at;
    if (at === null) {
      const from = this.current === null ? program.first : program.find(this.current);
      if (!program.atEnd(from)) this.show(from); // 今の行を消し、その後ろに行がなければ何もしない
    } else if (!program.atEnd(program.next(at))) this.show(program.next(at));
  }
  /** ↑：前の行（今の行がなければ最後の行。最初の行なら何もしない）。 */
  up() {
    const { program } = this.basic;
    if (program.empty) return;
    const at = this.at;
    if (at === null) this.show([...program.lines()].at(-1));
    else if (program.previous(at) != null) this.show(program.previous(at));
  }

  // ---- 直す ------------------------------------------------------------------------------------
  /** 直すのをやめる。 */
  leave() {
    this.cursor = null;
    this.shown = false;
  }
  /** 段 row の行の場所（なければ null）。 */
  placeAt(row) {
    return this.places.find(p => row >= p.row && row < p.row + p.rows) ?? null;
  }
  /** 行の文字（画面に出ていない続きも含む）。終わりの空白も残す（打った空白が消えないように。純正と同じ）。 @param {Place} p */
  textOf(p) {
    return p.text;
  }
  /** 行の i 文字目の、画面のマス（段 × 24 + 桁）。 */
  cellOf(p, i) {
    if (i < Columns) return p.row * Columns + i;
    const k = i - Columns;
    return (p.row + 1 + Math.floor(k / Wide)) * Columns + Indent.length + (k % Wide);
  }
  /** 段と桁が、行の何文字目か。 */
  indexOf(p, row, col) {
    return row === p.row ? col : Columns + (row - p.row - 1) * Wide + Math.max(0, col - Indent.length);
  }
  /** 行を出し直す。段が増えれば下の行に重ね、減れば空いた段を消す。 @returns {Place} */
  redraw(p, text) {
    const old = p.row + p.rows,
      place = this.place(p.row, text);
    for (let r = place.row + place.rows; r < Math.min(old, Rows); r++) this.m.screen.clearRow(r);
    return place;
  }
  /** カーソルを行の i 文字目に置く。 */
  moveCursor(p, i) {
    const cell = this.cellOf(p, i);
    this.cursor = { row: Math.floor(cell / Columns), col: cell % Columns, place: p, index: i };
  }
  /** 画面の一番下の行の、次のプログラムの行を下に出す。 @returns {Place | null} なければ null。 */
  next() {
    const { program } = this.basic,
      last = this.places.at(-1),
      number = last ? Number(/^\d+/.exec(this.textOf(last))?.[0] ?? NaN) : NaN,
      at = number >= 0 ? program.find(number + 1) : null;
    if (at === null || program.atEnd(at)) return null;
    return this.place(Rows, this.plain(at, true));
  }
  /** ← →：今の行を一番上に直す形で出し、行番号の後ろの空白の、左か右にカーソルを置く。 */
  *edit(key) {
    this.show(this.at, true);
    this.cursor = { row: 0, col: String(this.current).length + (key === "RIGHT" ? 1 : -1) };
    return yield* this.keys();
  }
  /** ENTER の後：入れた行の次の段の左端から続ける（画面の下なら、次の行を出すか、空の段を作る）。 */
  *resume() {
    let { row } = this.cursor;
    if (row >= Rows) {
      row = this.next()?.row ?? (this.scroll(), Rows - 1);
      this.m.screen.move(0, row);
    }
    this.cursor = { row, col: 0 };
    return yield* this.keys();
  }
  /** 直している間のキー。 @returns {Generator<unknown, import("./editor.js").Result & {edit?: boolean}>} */
  *keys() {
    const { editor } = this.basic,
      { keys, screen } = this.m;
    for (;;) {
      const { row, col, place, index } = this.cursor;
      let p = place && this.places.includes(place) ? place : this.placeAt(row);
      if (!p) {
        // 行のない段：初めの文字から、ふつうの入力になる
        editor.pos = editor.end = row * Columns;
        const key = yield* editor.key();
        if ("ch" in key || key.key === "ANS") {
          this.leave();
          screen.move(0, row);
          editor.open();
          keys.unget(key);
          return yield* editor.read();
        }
        if (key.key === "UP" && this.placeAt(row - 1)) this.cursor = { row: row - 1, col: 0 };
        else if (!["UP", "DOWN", "ENTER", "LEFT", "RIGHT", "BS", "INS"].includes(key.key)) {
          this.leave();
          return key;
        }
        continue;
      }
      let text = this.textOf(p),
        i = Math.min(p === place ? index : this.indexOf(p, row, col), text.length);
      editor.pos = this.cellOf(p, i);
      editor.end = this.cellOf(p, text.length);
      const key = yield* editor.key();
      if ("ch" in key) {
        if ((editor.insert || i >= text.length) && text.length >= MostText) continue;
        text = text.slice(0, i) + String.fromCharCode(key.ch) + text.slice(editor.insert ? i : i + 1);
        p = this.redraw(p, text);
        this.moveCursor(p, i + 1);
        continue;
      }
      switch (key.key) {
        case "LEFT":
          this.moveCursor(p, Math.max(0, i - 1));
          break;
        case "RIGHT":
          // 行の終わりからは、次の段の左端へ（純正と同じ。行は入れない）
          if (i < text.length) this.moveCursor(p, i + 1);
          else if (p.row + p.rows < Rows) this.cursor = { row: p.row + p.rows, col: 0 };
          break;
        case "BS":
          if (!key.shift && i === 0) break;
          if (!key.shift) i--;
          p = this.redraw(p, text.slice(0, i) + text.slice(i + 1));
          this.moveCursor(p, i);
          break;
        case "INS":
          editor.insert = !editor.insert;
          break;
        case "UP":
          // shortcut: 一番上の段では動かない（前の行を出すかは、実機で確かめていない）
          if (row > 0) this.cursor = { row: row - 1, col };
          break;
        case "DOWN":
          if (this.placeAt(row + 1)) this.cursor = { row: row + 1, col };
          else if (row + 1 >= Rows && p === this.places.at(-1) && this.next()) this.cursor = { row: Rows - 1, col };
          break;
        case "ENTER":
          screen.move(0, Math.min(p.row + p.rows, Rows));
          this.cursor = { row: p.row + p.rows, col: 0 };
          return { text, edit: true };
        case "ANS":
          break;
        default:
          this.leave();
          return key;
      }
    }
  }
}
