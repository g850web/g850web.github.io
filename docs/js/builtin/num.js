// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の数：10 進の桁で持ち、実機と同じ桁数で切り捨て・丸めをする。
//
// 計算の途中は 12 桁で持ち、変数に入れるとき、比べるとき、表示するときに 10 桁へ丸める。足し算と割り算の結果は
// 12 桁で切り捨て、掛け算の結果は 10 桁に丸める（純正の ROM で、1/3*3-1 や 1E10/3-3333333333 などを
// 計算して確かめた）。
import { BasicError, Fault } from "./errors.js";

export const Digits = 12;
/** 変数に入れるときに落とす桁（12 → 10）。 */
const StoreCut = 2;
const MostExponent = 99;

const powers = [1n];
/** 10 の n 乗。 @param {number} n @returns {bigint} */
export function ten(n) {
  while (powers.length <= n) powers.push(powers.at(-1) * 10n);
  return powers[n];
}

/**
 * 数。値は ±m × 10^(e − 11)。m は 12 桁ちょうど（0 なら 0n、e も 0）。
 */
export class Num {
  /**
   * @param {boolean} neg 負か。
   * @param {number} e 指数（先頭の桁の位）。
   * @param {bigint} m 仮数（12 桁の整数）。
   */
  constructor(neg, e, m) {
    this.neg = neg;
    this.e = e;
    this.m = m;
  }
  /** 0 か。 */
  get zero() {
    return this.m === 0n;
  }
}

/** 0。 */
export const zero = () => new Num(false, 0, 0n);

/**
 * m × 10^scale を、12 桁に合わせて（余りは切り捨て）数にする。
 * @param {boolean} neg
 * @param {bigint} m 0 以上。
 * @param {number} scale
 * @returns {Num}
 * @throws {BasicError} 大きすぎるとき（Overflow）。
 */
export function normal(neg, m, scale) {
  if (m === 0n) return zero();
  const length = m.toString().length,
    e = length - 1 + scale;
  if (length > Digits) m /= ten(length - Digits);
  else if (length < Digits) m *= ten(Digits - length);
  if (e > MostExponent) throw new BasicError(Fault.Overflow);
  if (e < -MostExponent) return zero();
  return new Num(neg, e, m);
}

/** 整数 → 数。 @param {number} n @returns {Num} */
export const fromInt = n => normal(n < 0, BigInt(Math.abs(Math.trunc(n))), 0);

/** 符号を変える。 @param {Num} a @returns {Num} */
export const negate = a => (a.zero ? a : new Num(!a.neg, a.e, a.m));
/** 絶対値。 @param {Num} a @returns {Num} */
export const absolute = a => new Num(false, a.e, a.m);

/** 仮数を 1 つ上の桁へ繰り上げたあとの数。 */
function carried(neg, e, m) {
  if (m >= ten(Digits)) {
    m /= 10n;
    e++;
  }
  if (e > MostExponent) throw new BasicError(Fault.Overflow);
  if (e < -MostExponent) return zero();
  return new Num(neg, e, m);
}

/** 足し算。 @param {Num} a @param {Num} b @returns {Num} */
export function add(a, b) {
  if (a.zero) return b;
  if (b.zero) return a;
  if (b.e > a.e || (b.e === a.e && b.m > a.m)) [a, b] = [b, a];
  const gap = a.e - b.e,
    small = gap >= Digits ? 0n : b.m / ten(gap);
  if (a.neg === b.neg) return carried(a.neg, a.e, a.m + small);
  // 打ち消し合って 12 桁目だけが残ったときは 0（1E11+1-1E11 や 2/3+1/3-1 が 0 になる）
  const rest = a.m - small;
  return rest < 10n ? zero() : normal(a.neg, rest, a.e - Digits + 1);
}
/** 引き算。 @param {Num} a @param {Num} b @returns {Num} */
export const subtract = (a, b) => add(a, negate(b));

/** 掛け算（結果は 10 桁に丸める）。 @param {Num} a @param {Num} b @returns {Num} */
export function multiply(a, b) {
  if (a.zero || b.zero) return zero();
  return round(normal(a.neg !== b.neg, a.m * b.m, a.e + b.e - 2 * (Digits - 1)));
}

/** 割り算。 @param {Num} a @param {Num} b @returns {Num} @throws {BasicError} 0 で割るとき。 */
export function divide(a, b) {
  if (b.zero) throw new BasicError(Fault.DivisionByZero);
  if (a.zero) return a;
  return normal(a.neg !== b.neg, (a.m * ten(Digits)) / b.m, a.e - b.e - Digits);
}

/** 10 桁に四捨五入する（変数に入れるとき、比べるとき、表示するとき）。 @param {Num} a */
export function round(a) {
  const cut = ten(StoreCut);
  return a.m % cut ? carried(a.neg, a.e, ((a.m + cut / 2n) / cut) * cut) : a;
}

/** 10 桁に切り捨てる。 @param {Num} a */
export const cutOff = a => new Num(a.neg, a.e, (a.m / ten(StoreCut)) * ten(StoreCut));

/** 比べる。 @param {Num} a @param {Num} b @returns {number} −1、0、1。 */
export function compare(a, b) {
  [a, b] = [round(a), round(b)];
  const sign = x => (x.zero ? 0 : x.neg ? -1 : 1);
  if (sign(a) !== sign(b)) return Math.sign(sign(a) - sign(b));
  if (a.zero) return 0;
  const size = a.e !== b.e ? a.e - b.e : a.m > b.m ? 1 : a.m < b.m ? -1 : 0;
  return Math.sign(size) * sign(a);
}

/** 整数部だけにする（0 の方向へ）。 @param {Num} a @returns {Num} */
export function truncate(a) {
  if (a.e < 0) return zero();
  const cut = Digits - 1 - a.e;
  return cut <= 0 ? a : new Num(a.neg, a.e, (a.m / ten(cut)) * ten(cut));
}
/** INT：小さいほうの整数。 @param {Num} a @returns {Num} */
export function floor(a) {
  const whole = truncate(a);
  if (!a.neg || (whole.e === a.e && whole.m === a.m)) return whole;
  return add(whole, fromInt(-1));
}

/** 整数部を bigint にする（0 の方向へ切り捨て）。 @param {Num} a @returns {bigint} */
export function toBig(a) {
  if (a.e < 0) return 0n;
  const cut = Digits - 1 - a.e,
    v = cut >= 0 ? a.m / ten(cut) : a.m * ten(-cut);
  return a.neg ? -v : v;
}
/**
 * 整数にする（0 の方向へ切り捨て）。
 * @param {Num} a
 * @param {number} low @param {number} high 範囲。
 * @param {number} [fault] 範囲の外のときのエラー。
 * @returns {number}
 */
export function toInt(a, low, high, fault = Fault.OutOfRange) {
  const v = toBig(a);
  if (v < BigInt(low) || v > BigInt(high)) throw new BasicError(fault);
  return Number(v);
}
/** JavaScript の数にする（関数の計算に使う）。 @param {Num} a @returns {number} */
export const toNumber = a => (a.zero ? 0 : (a.neg ? -1 : 1) * Number(`${a.m}e${a.e - Digits + 1}`));

// ---- メモリの形 --------------------------------------------------------------------------------
/** 符号のビット（2 バイト目の下の 4 ビット）。 */
const Negative = 8;
/**
 * 数 → 変数の形（8 バイト）：指数 3 桁（10 の補数の BCD）と符号、仮数 10 桁の BCD、0。
 * 純正の ROM で変数を PEEK して見た形と同じ。
 * @param {Num} a 10 桁に丸めた数。
 * @returns {number[]}
 */
export function toBytes(a) {
  if (a.zero) return [0, 0, 0, 0, 0, 0, 0, 0];
  const e = String((a.e + 1000) % 1000).padStart(3, "0"),
    digits = (a.m / ten(StoreCut)).toString().padStart(10, "0");
  return [
    parseInt(e.slice(0, 2), 16),
    (parseInt(e[2], 16) << 4) | (a.neg ? Negative : 0),
    ...digits.match(/../g).map(pair => parseInt(pair, 16)),
    0,
  ];
}
/**
 * 変数の形 → 数。
 * @param {ArrayLike<number>} b 8 バイト。
 * @returns {Num}
 */
export function fromBytes(b) {
  let m = 0n;
  for (let i = 2; i < 7; i++) m = m * 100n + BigInt((b[i] >> 4) * 10 + (b[i] & 15));
  if (m === 0n) return zero();
  const digit = x => (x >> 4) * 10 + (x & 15),
    raw = digit(b[0]) * 10 + (b[1] >> 4),
    e = raw >= 500 ? raw - 1000 : raw;
  return normal((b[1] & Negative) !== 0, m, e - 9);
}

// ---- 文字 --------------------------------------------------------------------------------------
/** 後ろの 0 を除いた、10 桁の仮数の桁。 */
const significant = a => (a.m / ten(StoreCut)).toString().replace(/0+$/, "") || "0";

/** 指数の形：仮数と「E」、符号（+ は空白）と 2 桁の指数。 */
function exponential(sign, digits, e) {
  return `${sign}${digits[0]}.${digits.slice(1)}E${e < 0 ? "-" : " "}${String(Math.abs(e)).padStart(2, "0")}`;
}

/**
 * PRINT の形の文字にする（符号は「-」だけ。整数の後ろにも「.」を付ける）。
 * 10 桁に収まれば小数の形、収まらなければ指数の形。
 * @param {Num} a
 * @returns {string}
 */
export function text(a) {
  a = round(a);
  if (a.zero) return "0.";
  const sign = a.neg ? "-" : "",
    digits = significant(a),
    { e } = a;
  if (e >= 0 && e < 10) return sign + digits.slice(0, e + 1).padEnd(e + 1, "0") + "." + digits.slice(e + 1);
  if (e < 0 && digits.length - e - 1 <= 9) return `${sign}0.${"0".repeat(-e - 1)}${digits}`;
  return exponential(sign, digits, e);
}
/**
 * 計算の答えの形の文字にする（RUN モードで式だけを打ったとき）。1 より小さい数は、小数の 10 桁に収まる分だけを
 * 出す（後ろは切り捨て）。
 * @param {Num} a
 * @returns {string}
 */
export function answerText(a) {
  a = round(a);
  if (a.zero || a.e >= 0) return text(a);
  const sign = a.neg ? "-" : "",
    digits = significant(a),
    shown = `${"0".repeat(-a.e - 1)}${digits}`.slice(0, 9).replace(/0+$/, "");
  return shown ? `${sign}0.${shown}` : exponential(sign, digits, a.e);
}

const Digit = /[0-9]/;
/**
 * 文字の並びの始めから、符号のない数を読む（10 桁を越える桁は切り捨て）。
 * @param {string} s
 * @param {number} [at=0]
 * @returns {{num: Num, end: number} | null} 数でなければ null。end は数の次の位置。
 */
export function parse(s, at = 0) {
  if (!s[at] || !(Digit.test(s[at]) || s[at] === ".")) return null;
  let whole = "",
    fraction = "",
    dot = false,
    end = at;
  for (let i = at; ; i++) {
    const c = s[i] ?? "";
    if (Digit.test(c)) {
      if (dot) fraction += c;
      else whole += c;
    } else if (c === "." && !dot) dot = true;
    else break;
    end = i + 1;
  }
  // 指数：E の後ろに、符号と数字。数字がなければ数の続きではない。
  let exponent = 0;
  if ((s[end] ?? "").toUpperCase() === "E") {
    let i = end + 1;
    const sign = s[i];
    if (sign === "+" || sign === "-") i++;
    if (Digit.test(s[i] ?? "")) {
      let digits = "";
      for (; Digit.test(s[i] ?? ""); i++) digits += s[i];
      exponent = Number(digits) * (sign === "-" ? -1 : 1);
      end = i;
    }
  }
  const all = (whole + fraction).replace(/^0+/, ""),
    lead = all.slice(0, 10); // 仮数は初めの 10 桁（後ろは切り捨て）
  if (!lead) return { num: zero(), end };
  return { num: normal(false, BigInt(lead), exponent - fraction.length + all.length - lead.length), end };
}
