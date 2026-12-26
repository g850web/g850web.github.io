// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の変数。
//
// 1 文字の変数 A〜Z（と A$〜Z$）は、実機と同じく RAM の決まった所（Z が 7800h、A が 78C8h、8 バイトずつ）に置く。
// A と A$ は同じ所を使い、文字列は F5h と 7 文字まで（純正の ROM で PEEK して確かめた形）。ほかの変数と配列は
// JavaScript の側に持ち、実機なら使う大きさだけ、変数の区画の下の端（79FCh）を下げておく（空きと Out of memory のため）。
import { BasicError, Fault } from "./errors.js";
import { Area } from "./program.js";
import { fromBytes, round, toBytes, zero } from "./num.js";

/** 型。 */
export const Type = { Number: 0, String: 1 };
/** 変数の区画の上の端（空のときの 79FCh）。 */
export const VariablesTop = 0x7700;
const FixedBase = 0x7800,
  FixedSize = 8,
  TextMark = 0xf5,
  MostFixedText = 7;
/** 変数の記録の頭（名前 2、長さ 2、次元と大きさ 3）と、値の大きさ。 */
const Header = 7,
  NumberSize = 8,
  TextSize = 16;
/** 文字列の長さの上限。 */
export const MostText = 255;

/**
 * 変数の 1 つの場所（代入と、FOR の変数に使う）。
 * @typedef {{key: string, type: number, index: number}} Place index は配列の要素の番号（配列でなければ -1）。
 */

/** 変数。 */
export class Variables {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
    this.reset();
  }
  /** A〜Z のほかの変数と配列をすべて消す。 */
  reset() {
    /** 名前（$ 付き）→ 値。 */
    this.values = new Map();
    /** 配列の名前（$ 付き）→ {type, dims, width, data}。width は文字列の長さの上限。 */
    this.arrays = new Map();
    this.used = 0;
    this.m.w16(Area.Variables, VariablesTop);
  }
  /** CLEAR：A〜Z も 0 にする。 */
  clear() {
    this.reset();
    this.m.store(FixedBase, new Uint8Array(26 * FixedSize));
  }
  /** 保存する状態。 */
  state() {
    const plain = v => (typeof v === "string" ? v : toBytes(v));
    return {
      used: this.used,
      values: [...this.values].map(([k, v]) => [k, plain(v)]),
      arrays: [...this.arrays].map(([k, { type, dims, width, data }]) => [
        k,
        { type, dims, width, count: data.length, data: data.flatMap((v, i) => [[i, plain(v)]]) },
      ]),
    };
  }
  /** 保存した状態に戻す。 */
  restore({ used, values, arrays }) {
    const value = v => (typeof v === "string" ? v : fromBytes(v));
    this.used = used;
    this.values = new Map(values.map(([k, v]) => [k, value(v)]));
    this.arrays = new Map(
      arrays.map(([k, { type, dims, width, count, data }]) => {
        const items = new Array(count);
        for (const [i, v] of data) items[i] = value(v);
        return [k, { type, dims, width, data: items }];
      }),
    );
  }
  /** A〜Z の番地。 @param {string} letter */
  fixedAt(letter) {
    return FixedBase + (0x5a - letter.charCodeAt(0)) * FixedSize;
  }
  /**
   * 変数の区画を広げる。
   * @param {number} bytes
   * @throws {BasicError} 空きがないとき。
   */
  charge(bytes) {
    if (bytes > this.m.basic.program.free) throw new BasicError(Fault.OutOfMemory);
    this.used += bytes;
    this.m.w16(Area.Variables, VariablesTop - this.used);
  }

  // ---- 読み書き --------------------------------------------------------------------------------
  /** まだ代入していない値。 */
  empty(type) {
    return type === Type.String ? "" : zero();
  }
  /**
   * 値を読む（ない変数は 0 か空の文字列。作りはしない）。
   * @param {Place} place
   * @returns {import("./num.js").Num | string}
   */
  get({ key, type, index }) {
    if (index >= 0) return this.arrays.get(key).data[index] ?? this.empty(type);
    if (key.length === 1 || (key.length === 2 && type === Type.String)) return this.getFixed(key[0], type);
    return this.values.get(key) ?? this.empty(type);
  }
  /** A〜Z の値。数の所を文字列として（その逆も）読むとエラー。 */
  getFixed(letter, type) {
    const bytes = this.m.read(this.fixedAt(letter), FixedSize),
      isText = bytes[0] === TextMark;
    if (type === Type.String) {
      if (isText) return String.fromCharCode(...bytes.slice(1, 1 + MostFixedText)).replace(/\0.*$/s, "");
      if (bytes.every(b => b === 0)) return "";
      throw new BasicError(Fault.FixedType);
    }
    if (isText) throw new BasicError(Fault.FixedType);
    return fromBytes(bytes);
  }
  /**
   * 代入する。
   * @param {Place} place
   * @param {import("./num.js").Num | string} value
   * @throws {BasicError}
   */
  set({ key, type, index }, value) {
    if ((typeof value === "string") !== (type === Type.String)) throw new BasicError(Fault.Type);
    if (type === Type.Number) value = round(value);
    if (index >= 0) {
      const array = this.arrays.get(key);
      if (type === Type.String && value.length > array.width) throw new BasicError(Fault.StringTooLong);
      array.data[index] = value;
    } else if (key.length === 1 || (key.length === 2 && type === Type.String)) {
      const bytes = type === Type.String ? [TextMark, ...[...value.slice(0, MostFixedText)].map(c => c.charCodeAt(0))] : toBytes(value);
      this.m.store(this.fixedAt(key[0]), [...bytes, ...Array(FixedSize - bytes.length).fill(0)]);
    } else {
      if (type === Type.String && value.length > TextSize) throw new BasicError(Fault.StringTooLong);
      if (!this.values.has(key)) this.charge(Header + (type === Type.String ? TextSize : NumberSize));
      this.values.set(key, value);
    }
  }

  // ---- 配列 ------------------------------------------------------------------------------------
  /**
   * 配列を作る。
   * @param {string} key $ 付きの名前。
   * @param {number} type
   * @param {number[]} dims 次元ごとの最大の添字（2 次元まで）。
   * @param {number} [width] 文字列の長さの上限。
   */
  dim(key, type, dims, width = TextSize) {
    if (this.arrays.has(key)) throw new BasicError(Fault.Duplicate);
    if (dims.length > 2 || dims.some(d => d > 255)) throw new BasicError(Fault.Subscript);
    const count = dims.reduce((n, d) => n * (d + 1), 1);
    this.charge(Header + count * (type === Type.String ? width : NumberSize));
    this.arrays.set(key, { type, dims, width, data: new Array(count) });
  }
  /** 配列の要素の場所。 @param {string} key @param {number[]} indices @returns {Place} */
  element(key, indices) {
    const array = this.arrays.get(key);
    if (!array) throw new BasicError(Fault.NoDim);
    if (indices.length !== array.dims.length) throw new BasicError(Fault.Subscript);
    let index = 0;
    indices.forEach((n, i) => {
      if (n > array.dims[i]) throw new BasicError(Fault.Subscript);
      index = index * (array.dims[i] + 1) + n;
    });
    return { key, type: array.type, index };
  }
  /** 配列を消す（なければ何もしない）。 @param {string} key */
  erase(key) {
    const array = this.arrays.get(key);
    if (!array) return;
    this.arrays.delete(key);
    this.charge(-(Header + array.data.length * (array.type === Type.String ? array.width : NumberSize)));
  }
}
