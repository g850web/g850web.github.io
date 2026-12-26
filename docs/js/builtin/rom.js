// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の、機械語から呼べる ROM の入口。番地とレジスタの使い方は、どれも公開資料のもの
// （ver0 の「PC-G800 系 IOCS」、説明書の付録）。働きは JavaScript でまねて、呼んだところへ戻す。
// 戻すレジスタと、画面の端での動きは、純正の ROM を機械語から呼んで確かめた。
import { R, Tick } from "./cpu.js";
import { Columns, Rows } from "./screen.js";

/** 入口の番地。 */
const Entry = {
  PutChar: 0xbe62, // 1 文字表示：A 文字、D 行、E 桁
  PutSymbol: 0xbe5f, // 1 文字表示（記号の字も）
  Repeat: 0xbfee, // 同じ文字を B 個：A 文字、DE 位置
  PutText: 0xbff1, // 文字列表示：B 文字数、DE 位置、HL 文字列
  Pattern: 0xbfd0, // パターン表示：B バイト数、D 行、E 桁、HL 点の並び
  Scroll: 0xbfeb, // 画面を 1 行送る
  InsertLine: 0xbe65, // DE の位置から画面の終わりまでを、1 行下へずらす
  KeyNow: 0xbe53, // キーを待たずに読む：A キーコード、キーがあれば Cy
  KeyWait: 0xbcfd, // キーを待って読む：A キーコード
  KeyChar: 0xbe56, // キーコード → 文字：A
  Hex2: 0xbd09, // 16 進 2 桁の入力：A
  Hex4: 0xbd0f, // 16 進 4 桁の入力：HL
  PowerOff: 0xc110, // 電源を切る
};

/** ROM の入口。 */
export class Rom {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
    this.work = new Map(
      Object.entries({
        PutChar: () => this.putChar(),
        PutSymbol: () => this.putChar(),
        Repeat: () => this.repeat(),
        PutText: () => this.putText(),
        Pattern: () => this.pattern(),
        Scroll: () => this.scroll(),
        InsertLine: () => this.insertLine(),
        KeyNow: () => this.keyNow(),
        KeyWait: () => this.keyWait(),
        KeyChar: () => this.keyChar(),
        Hex2: () => this.hexInput(2),
        Hex4: () => this.hexInput(4),
        PowerOff: () => this.powerOff(),
      }).map(([name, work]) => [Entry[name], work]),
    );
  }
  /**
   * 入口に来た。CPU は止まっているので、働きを済ませて戻す（待つものは枠に積む）。
   * @param {number} p 番地。
   * @returns {boolean} まねている入口か。
   */
  enter(p) {
    const work = this.work.get(p);
    if (!work) return false;
    const result = work();
    if (result && typeof result.next === "function") {
      // 戻り番地は SP にあるまま。働きが済んだら RET（Stub.Return）へ進める
      this.m.enter("rom", result, { entry: p, done: out => this.m.returnCall(out) });
    } else this.m.returnCall(result ?? {});
    return true;
  }
  /** レジスタ。 */
  get a() {
    return this.m.reg(R.A);
  }
  get b() {
    return this.m.reg(R.BC) >> 8;
  }
  get de() {
    return this.m.reg(R.DE);
  }
  get hl() {
    return this.m.reg(R.HL);
  }
  /** DE の位置（D 行、E 桁）。 */
  get position() {
    const de = this.de;
    return { row: de >> 8, col: de & 0xff };
  }

  // ---- 画面 ------------------------------------------------------------------------------------
  putChar() {
    const { row, col } = this.position;
    if (row < Rows && col < Columns) this.m.screen.put(col, row, this.a);
  }
  /**
   * 文字を順に出す（右の端の次は次の行）。B を数え下げ、DE は最後に出した文字の位置で戻る。
   * @param {(i: number) => number} code i 文字目。
   * @param {boolean} scroll 一番下の行の次：画面を送って続けるか、やめるか（DE は画面の外、B は残りの数）。
   * @returns {{b: number, de: number, scrolled: number, count: number}}
   */
  write(code, scroll) {
    const { screen } = this.m;
    let { row, col } = this.position,
      b = this.b || 256,
      scrolled = 0,
      count = 0;
    for (;;) {
      if (row >= Rows) {
        if (!scroll) break;
        screen.scrollUp();
        row = Rows - 1;
        scrolled++;
      }
      if (col < Columns) screen.put(col, row, code(count));
      count++;
      if (--b === 0) break;
      if (++col >= Columns) {
        col = 0;
        row++;
      }
    }
    return { b, de: (row << 8) | col, scrolled, count };
  }
  /** 同じ文字を B 個（画面の下の端でやめる）。C は文字になる。 */
  repeat() {
    const { b, de } = this.write(() => this.a, false);
    return { bc: (b << 8) | this.a, de };
  }
  /** 文字列（画面の下の端では送る）。C は送った行の数、HL は最後の文字の番地。 */
  putText() {
    const { hl } = this,
      { b, de, scrolled, count } = this.write(i => this.m.r8((hl + i) & 0xffff), true);
    return { bc: (b << 8) | (scrolled & 0xff), de, hl: (hl + count - 1) & 0xffff };
  }
  /** パターン：1 バイトが縦 8 ドット（下のビットが上）。左の端は E × 6 の下 8 ビット（純正と同じ）。 */
  pattern() {
    const { screen } = this.m,
      b = this.b || 256,
      { row, col } = this.position,
      x = (col * 6) & 0xff;
    const bytes = this.m.read(this.hl, b);
    if (row < Rows) bytes.forEach((v, i) => x + i < 144 && screen.setByte(x + i, row, v));
    return { hl: (this.hl + b - 1) & 0xffff };
  }
  scroll() {
    this.m.screen.scrollUp();
  }
  /** DE の位置から画面の終わりまでの文字を 24 文字分うしろへずらし、空いた所を空白にする。 */
  insertLine() {
    const { screen } = this.m,
      { row, col } = this.position,
      from = row * Columns + col,
      cells = Columns * Rows;
    if (row >= Rows || col >= Columns) return;
    for (let i = cells - 1; i >= from; i--) {
      const code = i - Columns >= from ? screen.at(i - Columns) : 0x20;
      screen.put(i % Columns, Math.floor(i / Columns), code);
    }
  }

  // ---- キー ------------------------------------------------------------------------------------
  keyNow() {
    const code = this.m.keys.pressed();
    return { a: code, carry: code !== 0 };
  }
  *keyWait() {
    const { keys } = this.m;
    while (keys.pressed()) yield Tick; // 押したままのキーは、離すまで待つ
    let code = 0;
    while (!(code = keys.pressed())) yield Tick;
    // 読んだキーは、BASIC の入力に残さない（純正と同じ）
    yield Tick;
    keys.flush();
    return { a: code };
  }
  keyChar() {
    return { a: this.m.keys.charOf(this.a & 0x7f, (this.a & 0x80) !== 0) };
  }
  /** 16 進の入力：数字と A〜F を打った数だけ読み、画面には出さない。 */
  *hexInput(digits) {
    const { keys } = this.m;
    let value = 0;
    for (let n = 0; n < digits; ) {
      const key = yield* keys.get();
      const c = "ch" in key ? String.fromCharCode(key.ch).toUpperCase() : "";
      if (!/^[0-9A-F]$/.test(c)) continue;
      value = value * 16 + parseInt(c, 16);
      n++;
    }
    return digits === 2 ? { a: value } : { hl: value };
  }
  *powerOff() {
    yield* this.m.keys.powerOff();
  }
}
