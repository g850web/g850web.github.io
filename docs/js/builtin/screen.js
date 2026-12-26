// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の画面：文字（24 桁 × 6 行）、点と線、表示シンボル。
//
// 画面の文字は JavaScript の側に持ち（text）、液晶の表示 RAM にはその字形を描く。表示 RAM は 144 列 × 8 段
// （64 ドット）で、液晶に出るのはそのうちの 6 段。縦のスクロールは、液晶の表示開始ラインを 8 ドットずつずらして行う。
// ずらした段数 k は 790Dh にあり（公開資料：下の 4 ビット × 8 が表示開始ライン）、画面の行 r は表示 RAM の段
// (r + k) mod 8 になる。表示 RAM へは、CPU と同じくポート 40h・41h を通して書く。
import { Font } from "./font.js";

export const Columns = 24,
  Rows = 6;
export const DotColumns = 144,
  DotRows = 48,
  GlyphWidth = 6;
/** 表示 RAM の 1 段の列の数と、表示シンボルの列（native/g850.h の VramWidth・SymbolColumn）。 */
const VramWidth = 166,
  SymbolColumn = 144;

/** RAM の番地（公開資料のワークエリア）。 */
export const Work = {
  StartRow: 0x790d, // 表示開始ラインの段（下の 4 ビット）
  OutX: 0x7920, // 次に文字を出す位置
  OutY: 0x7921,
  LastX: 0x7922, // 最後に PRINT で出した位置
  LastY: 0x7923,
  Located: 0x797d, // LOCATE で位置を決めたか、PRINT の後ろに ; があったか
  Lock: 0x7901, // ビット 1 CAPS、ビット 2 カナ、ビット 0 はいつも 1
};

/**
 * 表示シンボルの、表示シンボルの列のドットの行（native/g850.cpp の symbols_）。液晶のガラスの印の場所。
 */
export const Symbol = {
  Run: 1,
  Pro: 3,
  Text: 6,
  Casl: 11,
  Stat: 16,
  Second: 21,
  M: 23,
  Caps: 26,
  Kana: 31,
  Small: 33,
  De: 36,
  G: 38,
  Rad: 40,
  Const: 42,
  Print: 44,
  Busy: 46,
  Batt: 47,
};

/** 点の書き方。 */
export const Dot = { Set: 0, Clear: 1, Invert: 2 };

/** 画面。 */
export class TextScreen {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
    /** 画面の文字（24 桁 × 6 行）。 */
    this.text = new Uint8Array(Columns * Rows).fill(0x20);
    /** 画面を上へ送った回数（PRINT の時間を数える）。 */
    this.scrolls = 0;
  }
  /** ずらした段数。 */
  get shift() {
    return this.m.r8(Work.StartRow) & 7;
  }
  set shift(k) {
    this.m.w8(Work.StartRow, k & 7);
    this.sendStart();
  }
  /** 表示開始ラインを液晶へ送る。 */
  sendStart() {
    this.m.portWrite(0x40, 0x40 | (this.shift << 3));
  }

  // ---- 表示 RAM の 1 バイト（縦 8 ドット） ----------------------------------------------------
  /** 画面の行 → 表示 RAM の段。 @param {number} row 0〜5。 */
  bank(row) {
    return (row + this.shift) & 7;
  }
  /** 表示 RAM の 1 バイトを読む。 @param {number} x 0〜165。 @param {number} bank 段 0〜7。 */
  vram(x, bank) {
    const { m } = this;
    return m.heap[m.vramAt + bank * VramWidth + x];
  }
  /** 1 バイト読む。 @param {number} x @param {number} row @returns {number} */
  getByte(x, row) {
    return this.vram(x, this.bank(row));
  }
  /**
   * 表示 RAM に続けて書く（ポート 40h で場所を決め、41h へ書く。列は 1 つずつ進む）。
   * @param {number} x 初めの列。
   * @param {number} bank 段。
   * @param {ArrayLike<number>} bytes 書くバイト。
   */
  writeBytes(x, bank, bytes) {
    const { m } = this;
    m.portWrite(0x40, x & 0x0f);
    m.portWrite(0x40, 0x10 | (x >> 4));
    m.portWrite(0x40, 0xb0 | bank);
    for (let i = 0; i < bytes.length; i++) m.portWrite(0x41, bytes[i]);
  }
  /** 1 バイト書く。 @param {number} x @param {number} row @param {number} value */
  setByte(x, row, value) {
    if (this.getByte(x, row) !== (value & 0xff)) this.writeBytes(x, this.bank(row), [value & 0xff]);
  }

  // ---- 文字 ------------------------------------------------------------------------------------
  /** 文字の字形（6 バイト）。 @param {number} code @returns {Uint8Array} */
  glyph(code) {
    return Font.subarray(code * GlyphWidth, code * GlyphWidth + GlyphWidth);
  }
  /** 字形を描く。 @param {number} col @param {number} row @param {ArrayLike<number>} glyph */
  drawGlyph(col, row, glyph) {
    this.writeBytes(col * GlyphWidth, this.bank(row), glyph);
  }
  /** 文字の字形だけを描く（画面の文字は変えない）。 */
  draw(col, row, code) {
    this.drawGlyph(col, row, this.glyph(code));
  }
  /** 文字を置く。 @param {number} col 0〜23 @param {number} row 0〜5 @param {number} code */
  put(col, row, code) {
    this.text[row * Columns + col] = code;
    this.draw(col, row, code);
  }
  /** 画面の文字。 @param {number} at 位置（行 × 24 + 桁）。 @returns {number} */
  at(at) {
    return this.text[at];
  }
  /** その位置のマスを、画面の文字で描き直す。 @param {number} at */
  redraw(at) {
    if (at >= 0 && at < Columns * Rows) this.draw(at % Columns, Math.floor(at / Columns), this.at(at));
  }
  /** 行の点を消す（表示シンボルの列は残す）。 @param {number} row */
  clearDots(row) {
    this.writeBytes(0, this.bank(row), new Uint8Array(DotColumns));
  }
  /** 行を空白にする。 @param {number} row */
  clearRow(row) {
    this.text.fill(0x20, row * Columns, (row + 1) * Columns);
    this.clearDots(row);
  }
  /** 画面を消す（位置は変えない）。 */
  erase() {
    for (let row = 0; row < Rows; row++) this.clearRow(row);
  }
  /** 画面を消し、位置を左上にする。 */
  clear() {
    this.erase();
    this.move(0, 0);
  }
  /** 1 行上へ送る。表示シンボルは、ずらした段に描き直す。 */
  scrollUp() {
    this.scrolls++;
    const symbols = this.symbolBits();
    this.shift = this.shift + 1;
    this.clearDots(Rows - 1);
    this.setSymbols(symbols);
    this.text.copyWithin(0, Columns);
    this.text.fill(0x20, Columns * (Rows - 1));
  }

  // ---- 表示シンボル ----------------------------------------------------------------------------
  /** 表示シンボルの列の、画面の 48 ドット分（ビット y が行 y）。 @returns {bigint} */
  symbolBits() {
    let bits = 0n;
    for (let row = 0; row < Rows; row++) bits |= BigInt(this.vram(SymbolColumn, this.bank(row))) << BigInt(row * 8);
    return bits;
  }
  /** 表示シンボルの列を書く。 @param {bigint} bits */
  setSymbols(bits) {
    for (let row = 0; row < Rows; row++) {
      const value = Number((bits >> BigInt(row * 8)) & 0xffn);
      if (this.vram(SymbolColumn, this.bank(row)) !== value) this.writeBytes(SymbolColumn, this.bank(row), [value]);
    }
  }
  /** 表示シンボルを点ける・消す。 @param {number} y Symbol の値。 @param {boolean} on */
  symbol(y, on) {
    const bit = 1n << BigInt(y),
      bits = this.symbolBits();
    this.setSymbols(on ? bits | bit : bits & ~bit);
  }

  // ---- 文字の出力（出す位置は 7920h、7921h） ---------------------------------------------------
  get x() {
    return this.m.r8(Work.OutX);
  }
  set x(v) {
    this.m.w8(Work.OutX, v);
  }
  get y() {
    return this.m.r8(Work.OutY);
  }
  set y(v) {
    this.m.w8(Work.OutY, v);
  }
  /** 出す位置を変える。 @param {number} x @param {number} y */
  move(x, y) {
    this.x = x;
    this.y = y;
  }
  /** 一番下の行の下で待っていれば、画面を送る。 */
  settle() {
    if (this.y < Rows) return;
    this.scrollUp();
    this.y = Rows - 1;
  }
  /** 次の行の行頭へ。一番下の行からは、次の文字を出すまで画面を送らずに待つ。 */
  newline() {
    this.x = 0;
    if (this.y < Rows) this.y = this.y + 1;
    else {
      this.scrollUp();
      this.y = Rows;
    }
  }
  /** 24 桁目の右で待っていれば、次の行へ。 */
  wrap() {
    if (this.x >= Columns) this.newline();
  }
  /** 文字列を出す（文字コードはどれも字形として出す）。 @param {string} text */
  print(text) {
    for (let i = 0; i < text.length; i++) {
      this.wrap();
      this.settle();
      this.put(this.x, this.y, text.charCodeAt(i));
      this.x = this.x + 1;
    }
  }

  // ---- 点と線 ----------------------------------------------------------------------------------
  /** 点が点いているか。画面の外は -1。 @param {number} x @param {number} y @returns {number} */
  point(x, y) {
    if (x < 0 || x >= DotColumns || y < 0 || y >= DotRows) return -1;
    return (this.getByte(x, y >> 3) >> (y & 7)) & 1;
  }
  /** 点を描く。 @param {number} x @param {number} y @param {number} mode Dot の値。 @returns {boolean} 画面の中か。 */
  plot(x, y, mode) {
    if (x < 0 || x >= DotColumns || y < 0 || y >= DotRows) return false;
    const bit = 1 << (y & 7),
      old = this.getByte(x, y >> 3);
    this.setByte(x, y >> 3, mode === Dot.Set ? old | bit : mode === Dot.Clear ? old & ~bit : old ^ bit);
    return true;
  }
  /**
   * 縦 8 ドットを書く（bits のビット 0 が y）。
   * @param {number} x @param {number} y @param {number} bits
   * @param {number} mode 0：置き換え、1：点けるだけ、2：反転。
   */
  column(x, y, bits, mode) {
    if (x < 0 || x >= DotColumns) return;
    for (let row = Math.max(0, y >> 3); row <= Math.min(Rows - 1, (y + 7) >> 3); row++) {
      const move = y - row * 8,
        part = (move >= 0 ? bits << move : bits >> -move) & 0xff,
        mask = (move >= 0 ? 0xff << move : 0xff >> -move) & 0xff,
        old = this.getByte(x, row);
      this.setByte(x, row, mode === 0 ? (old & ~mask) | part : mode === 1 ? old | part : old ^ part);
    }
  }
}
