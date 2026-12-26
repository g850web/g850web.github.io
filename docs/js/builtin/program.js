// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC のプログラム（RAM の BASIC の区画）。
//
// 区画の初めと終わりの番地は 79E1h・79E3h にあり、どちらも FFh を指す（公開資料のワークエリアと、純正の ROM で
// PEEK して確かめた形）。行はその間にあり、行番号 2 バイト（上の桁が先）、長さ（中間コード + 0D）、中間コード、0D。
import { BasicError, Fault } from "./errors.js";
import { Mark, listing } from "./tokenizer.js";

/** RAM の番地。 */
export const Area = {
  Start: 0x79e1, // 区画の初め（FFh）
  End: 0x79e3, // 区画の終わり（FFh）
  Used: 0x79fe, // 使っている所の終わり（区画の終わり + 2）
  Variables: 0x79fc, // 変数の区画の下の端
};

/** 行の中間コードを、行の形（番号、長さ、中身、0D）にする。 */
const makeLine = (number, body) => [number >> 8, number & 0xff, body.length + 1, ...body, Mark.End];

/** BASIC のプログラム。 */
export class Program {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
  }
  /** 区画の終わりの FFh の番地。 */
  get end() {
    return this.m.r16(Area.End);
  }
  /** 最初の行の番地。 */
  get first() {
    return this.m.r16(Area.Start) + 1;
  }
  /** 行が 1 つもないか。 */
  get empty() {
    return this.atEnd(this.first);
  }
  /** プログラムの終わりか。 @param {number} at 行の番地。 */
  atEnd(at) {
    return at >= this.end || this.m.r8(at) === 0xff || this.m.r8(at + 2) === 0; // 長さ 0 の行（壊れたもの）も終わり
  }
  /** 次の行の番地。 */
  next(at) {
    return at + 3 + this.m.r8(at + 2);
  }
  /** 行番号。 */
  number(at) {
    return (this.m.r8(at) << 8) | this.m.r8(at + 1);
  }
  /** 行の番地を順に返す。 @param {number} [from] */
  *lines(from = this.first) {
    for (let at = from; !this.atEnd(at); at = this.next(at)) yield at;
  }
  /** number 以上の最初の行の番地（なければ終わりの番地）。 */
  find(number) {
    let at = this.first;
    while (!this.atEnd(at) && this.number(at) < number) at = this.next(at);
    return at;
  }
  /** 番号の行の番地。 @throws {BasicError} なければ Undefined line。 */
  line(number) {
    const at = this.find(number);
    if (this.atEnd(at) || this.number(at) !== number) throw new BasicError(Fault.UndefinedLine);
    return at;
  }
  /** 前の行の番地（最初の行なら null）。 */
  previous(at) {
    let last = null;
    for (const line of this.lines()) {
      if (line >= at) break;
      last = line;
    }
    return last;
  }
  /** 行の中間コード（0D はない）。 */
  body(at) {
    return this.m.read(at + 3, Math.max(0, this.m.r8(at + 2) - 1));
  }
  /** 行の中身の LIST の形。 */
  listing(at) {
    return listing(this.body(at));
  }
  /** 空きの大きさ（FRE。純正で、変数の区画の下の端 − 区画の終わり − 1 になるのを確かめた）。 */
  get free() {
    return Math.max(0, this.m.r16(Area.Variables) - this.end - 1);
  }
  /** 区画の終わりを set して、使っている所の終わりも直す。 */
  setEnd(end) {
    this.m.w8(end, 0xff);
    this.m.w16(Area.End, end);
    this.m.w16(Area.Used, end + 2);
  }
  /** 空にする。 */
  clear() {
    const start = this.m.r16(Area.Start);
    this.m.w8(start, 0xff);
    this.setEnd(start + 1);
  }
  /**
   * 番地の範囲（from から to の前まで）を bytes に替える。後ろの行は動かす。
   * @throws {BasicError} 入りきらないとき。
   */
  splice(from, to, bytes) {
    const { m } = this,
      end = this.end,
      grow = bytes.length - (to - from);
    if (grow > this.free) throw new BasicError(Fault.OutOfMemory);
    const rest = m.read(to, end - to);
    m.store(from, bytes);
    m.store(from + bytes.length, rest);
    this.setEnd(end + grow);
  }
  /**
   * 行を入れる（中身が空なら消す）。
   * @param {number} number @param {number[]} body 中間コード。
   * @throws {BasicError} 消す行がないとき。
   */
  store(number, body) {
    const at = this.find(number),
      exists = !this.atEnd(at) && this.number(at) === number;
    if (!body.length && !exists) throw new BasicError(Fault.UndefinedLine);
    this.splice(at, exists ? this.next(at) : at, body.length ? makeLine(number, body) : []);
  }
  /** 行番号の範囲を消す。 @param {number} from @param {number} to 両端を含む。 */
  remove(from, to) {
    const start = this.find(from),
      end = this.find(to + 1);
    if (start > end) throw new BasicError(Fault.BadLine);
    this.splice(start, end, []);
  }
  /** 行の並び（行の形の配列）でプログラムを替える。 @param {number[]} bytes */
  replace(bytes) {
    this.splice(this.first, this.end, bytes);
  }
}
