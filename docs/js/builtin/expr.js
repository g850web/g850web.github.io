// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の式：中間コードを読みながら計算する。
//
// 優先順位は、かっこ、関数、^、符号、* /、¥、MOD、+ −（¥ と MOD の位置は実機で確かめた）、比較、NOT、AND、OR XOR（説明書の付録の優先順位）。値は Num か
// 文字列。数の定数は中間コードの中で文字のままなので、読むたびに数にする。計算にかかる時間は basic.cost にためる。
import { BasicError, Fault, syntax } from "./errors.js";
import { R, ms } from "./cpu.js";
import * as math from "./math.js";
import {
  absolute,
  add,
  compare,
  divide,
  floor,
  fromInt,
  multiply,
  negate,
  normal,
  parse,
  round,
  subtract,
  text as numberText,
  toBig,
  toInt,
  truncate,
  zero,
} from "./num.js";
import { Mark, T } from "./tokenizer.js";
import { MostText, Type } from "./vars.js";

const Blank = 0x20,
  Open = 0x28,
  Close = 0x29,
  Comma = 0x2c,
  Dollar = 0x24,
  Yen = 0x5c;
/** かっこを重ねられる数。 */
const MostNesting = 16;
const True = fromInt(-1);
const truth = v => (v ? True : zero());

/** 計算の時間（ミリ秒。8 MHz の Z80 のだいたいの値）。 */
const Time = { constant: 0.4, variable: 0.3, element: 1.2, add: 0.5, multiply: 1.6, divide: 3, compare: 0.5 };
/** 関数の時間（ミリ秒）。 */
const FunctionTime = new Map(
  Object.entries({
    ...{ SIN: 25, COS: 25, TAN: 30, ASN: 30, ACS: 30, ATN: 25, LN: 20, LOG: 20, EXP: 20, TEN: 20, SQR: 10 },
    ...{ HSN: 30, HCS: 30, HTN: 30, AHS: 35, AHC: 35, AHT: 35, CUR: 40, FACT: 5, NCR: 10, NPR: 8, POL: 35, REC: 50 },
  }).map(([name, time]) => [T[name], ms(time)]),
);

/**
 * 文字の並びを数として読む（VAL、READ、INPUT）。
 * @param {string} s
 * @returns {{num: import("./num.js").Num, end: number}} end：読んだ所の次。
 */
export function readNumber(s) {
  let at = 0,
    neg = false;
  const skip = () => {
    while (s[at] === " ") at++;
  };
  for (skip(); s[at] === "-" || s[at] === "+"; at++, skip()) if (s[at] === "-") neg = !neg;
  if (s[at] === "&") {
    const [all, digits] = /^&H?([0-9A-F]*)/i.exec(s.slice(at));
    const num = fromHex(digits);
    return { num: neg ? negate(num) : num, end: at + all.length };
  }
  const found = parse(s, at);
  if (!found) return { num: zero(), end: at };
  return { num: neg ? negate(found.num) : found.num, end: found.end };
}
/** 16 進の数字の並び → 数（10 桁までの 2 の補数。±9999999999 まで）。 */
function fromHex(digits) {
  digits = digits.replace(/^0+/, "");
  if (digits.length > 10) throw new BasicError(Fault.Overflow);
  const v = BigInt.asIntN(40, BigInt("0x" + (digits || "0")));
  if (v > 9999999999n || v < -9999999999n) throw new BasicError(Fault.Overflow);
  return normal(v < 0n, v < 0n ? -v : v, 0);
}
/** HEX$：整数の数 → 16 進の文字列（負は 10 桁の 2 の補数）。 */
function hexText(a) {
  const v = toBig(a);
  if (v > 9999999999n || v < -9999999999n) throw new BasicError(Fault.OutOfRange);
  return BigInt.asUintN(40, v).toString(16).toUpperCase();
}

/** 数 1 つを受け取り、角度の単位によらない関数。 */
const Plain = new Map(
  Object.entries({
    TEN: math.tenTo,
    RCP: a => divide(fromInt(1), a),
    SQU: a => multiply(a, a),
    CUB: a => multiply(multiply(a, a), a),
    CUR: math.cur,
    HSN: math.hsn,
    HCS: math.hcs,
    HTN: math.htn,
    AHS: math.ahs,
    AHC: math.ahc,
    AHT: math.aht,
    FACT: math.fact,
    LN: math.ln_,
    LOG: math.log,
    EXP: math.exp_,
    SQR: math.sqr,
    INT: floor,
    FIX: truncate,
    ABS: absolute,
    SGN: a => (a.zero ? a : fromInt(a.neg ? -1 : 1)),
    DEG: math.deg,
    DMS: math.dms,
  }).map(([name, f]) => [T[name], f]),
);
/** 角度の関数。 */
const Angular = new Map(
  Object.entries({ SIN: math.sin, COS: math.cos, TAN: math.tan, ASN: math.asn, ACS: math.acs, ATN: math.atn }).map(
    ([name, f]) => [T[name], f],
  ),
);

/** 整数に四捨五入する（¥ と MOD の前）。 */
const nearest = a => truncate(add(a, normal(a.neg, 5n, -1)));

/** 式を計算するもの。位置は basic.pos。 */
export class Expressions {
  /** @param {import("./basic.js").Basic} basic */
  constructor(basic) {
    this.basic = basic;
    this.m = basic.m;
    /** 中間コードの並び（INPUT で打った式。ふだんは null で、メモリから読む）。 */
    this.source = null;
    this.seed = 0x1ca52f35;
    this.nesting = 0;
  }
  // ---- 中間コードを読む ------------------------------------------------------------------------
  /** 位置 at の 1 バイト。 */
  byte(at) {
    return this.source ? (this.source[at] ?? Mark.End) : this.m.r8(at);
  }
  /** 空白を飛ばして、次の 1 バイトを見る。 @returns {number} */
  peek() {
    const { basic } = this;
    let c = this.byte(basic.pos);
    while (c === Blank) c = this.byte(++basic.pos);
    return c;
  }
  /** 次が c なら進んで true。 @param {number} c */
  accept(c) {
    if (this.peek() !== c) return false;
    this.basic.pos++;
    return true;
  }
  /** 次が c でなければ Syntax error。 */
  expect(c) {
    if (!this.accept(c)) syntax();
  }
  /** 次がキーワード token なら進んで true。 @param {number} token */
  word(token) {
    if (!this.atWord(token)) return false;
    this.basic.pos += 2;
    return true;
  }
  /** 次がキーワード token か（進まない）。 */
  atWord(token) {
    return this.peek() === Mark.Keyword && this.byte(this.basic.pos + 1) === token;
  }
  /** 位置 at から、文字を n 個まで読む（行の終わりの前まで）。 */
  chars(at, n) {
    let s = "";
    for (let i = 0; i < n; i++) {
      const c = this.byte(at + i);
      if (c === Mark.End || c === Mark.Keyword) break;
      s += String.fromCharCode(c);
    }
    return s;
  }

  // ---- 値の形をそろえる ------------------------------------------------------------------------
  /** 数の式。 @returns {import("./num.js").Num} */
  number() {
    return this.plain(this.logic());
  }
  /** 文字列の式。 @returns {string} */
  string() {
    const v = this.logic();
    if (typeof v !== "string") throw new BasicError(Fault.Type);
    return v;
  }
  /**
   * 整数の式（小数は切り捨て）。
   * @param {number} low @param {number} high 範囲。
   * @param {number} [fault] 範囲の外のときのエラー。
   */
  integer(low, high, fault) {
    return toInt(this.number(), low, high, fault);
  }
  /** 番地の式（-32768〜65535。負は 2 の補数）。 */
  address() {
    return this.integer(-32768, 65535) & 0xffff;
  }
  /** 数であることを確かめる。 */
  plain(v) {
    if (typeof v === "string") throw new BasicError(Fault.Type);
    return v;
  }

  // ---- 優先順位 --------------------------------------------------------------------------------
  /** 式 1 つ。 @returns {import("./num.js").Num | string} */
  logic() {
    let left = this.conjunction();
    for (;;) {
      const token = this.atWord(T.OR) ? T.OR : this.atWord(T.XOR) ? T.XOR : 0;
      if (!token) return left;
      this.basic.pos += 2;
      const a = this.bits(left),
        b = this.bits(this.conjunction());
      left = fromInt(token === T.OR ? a | b : a ^ b);
    }
  }
  conjunction() {
    let left = this.negation();
    while (this.word(T.AND)) {
      const a = this.bits(left);
      left = fromInt(a & this.bits(this.negation()));
    }
    return left;
  }
  negation() {
    if (!this.word(T.NOT)) return this.comparison();
    return fromInt(~this.bits(this.negation()));
  }
  /** 論理演算の値（-32768〜32767）。 */
  bits(v) {
    this.basic.cost += ms(1);
    return toInt(this.plain(v), -32768, 32767);
  }
  /** 比較。 */
  comparison() {
    let left = this.sum();
    for (;;) {
      let less = false,
        equal = false,
        more = false;
      for (let n = 0; n < 2; n++) {
        const c = this.peek();
        if (c === 0x3c && !less) less = true;
        else if (c === 0x3d && !equal) equal = true;
        else if (c === 0x3e && !more) more = true;
        else break;
        this.basic.pos++;
      }
      if (!less && !equal && !more) return left;
      const right = this.sum();
      if (typeof left !== typeof right) throw new BasicError(Fault.Type);
      const order =
        typeof left === "string"
          ? left < right
            ? -1
            : left > right
              ? 1
              : 0
          : compare(this.plain(left), this.plain(right));
      this.basic.cost += ms(Time.compare);
      left = truth(order < 0 ? less : order > 0 ? more : equal);
    }
  }
  /** 足し算、引き算、文字列のつなぎ。 */
  sum() {
    let left = this.remainder();
    for (;;) {
      const c = this.peek();
      if (c !== 0x2b && c !== 0x2d) return left;
      this.basic.pos++;
      const right = this.remainder();
      if (c === 0x2b && typeof left === "string" && typeof right === "string") {
        left += right;
        if (left.length > MostText) throw new BasicError(Fault.StringTooLong);
      } else left = (c === 0x2b ? add : subtract)(this.plain(left), this.plain(right));
      this.basic.cost += ms(Time.add);
    }
  }
  /** 余り（MOD）。¥ より弱い（実機で 9 MOD 4¥2 は 1）。 */
  remainder() {
    let left = this.quotient();
    while (this.atWord(T.MOD)) {
      this.basic.pos += 2;
      const b = nearest(this.plain(this.quotient())),
        a = nearest(this.plain(left));
      left = subtract(a, multiply(truncate(divide(a, b)), b));
      this.basic.cost += ms(Time.divide);
    }
    return left;
  }
  /** 整数の割り算（¥）。* / より弱い（実機で 7¥2*2 は 1）。 */
  quotient() {
    let left = this.term();
    while (this.peek() === Yen) {
      this.basic.pos++;
      const b = nearest(this.plain(this.term()));
      left = truncate(divide(nearest(this.plain(left)), b));
      this.basic.cost += ms(Time.divide);
    }
    return left;
  }
  /** 掛け算、割り算。 */
  term() {
    let left = this.signed();
    for (;;) {
      const c = this.peek();
      if (c !== 0x2a && c !== 0x2f) return left;
      this.basic.pos++;
      const right = this.plain(this.signed());
      left = (c === 0x2a ? multiply : divide)(this.plain(left), right);
      this.basic.cost += ms(c === 0x2a ? Time.multiply : Time.divide);
    }
  }
  /** 符号。 */
  signed() {
    const c = this.peek();
    if (c !== 0x2b && c !== 0x2d) return this.power();
    this.basic.pos++;
    const v = this.signed();
    if (typeof v === "string") syntax();
    return c === 0x2b ? v : negate(v);
  }
  /** 累乗（右から：3^3^2 は 3^9。指数には符号を付けられる）。 */
  power() {
    const base = this.value();
    if (!this.accept(0x5e)) return base;
    const c = this.peek();
    if (c === 0x2b || c === 0x2d) this.basic.pos++;
    let exponent = this.plain(this.power());
    if (c === 0x2d) exponent = negate(exponent);
    this.basic.cost += ms(25);
    return math.power(this.plain(base), exponent);
  }

  // ---- 値 --------------------------------------------------------------------------------------
  /** 値 1 つ：定数、変数、かっこ、関数。 */
  value() {
    const { basic } = this,
      c = this.peek();
    if ((c >= 0x30 && c <= 0x39) || c === 0x2e) {
      const found = parse(this.chars(basic.pos, 40));
      if (!found) syntax();
      basic.pos += found.end;
      basic.cost += ms(Time.constant);
      return found.num;
    }
    if (c >= 0x41 && c <= 0x5a) return basic.vars.get(this.variable(false));
    if (c === Mark.Keyword) {
      const token = this.byte(basic.pos + 1);
      basic.pos += 2;
      basic.cost += FunctionTime.get(token) ?? ms(1.5);
      return this.call(token);
    }
    if (c === Open) {
      if (this.nesting >= MostNesting) throw new BasicError(Fault.Buffer);
      basic.pos++;
      this.nesting++;
      try {
        const v = this.logic();
        this.accept(Close); // 閉じかっこは省ける
        return v;
      } finally {
        this.nesting--;
      }
    }
    if (c === 0x22) {
      let at = basic.pos + 1,
        text = "";
      for (let b = this.byte(at); b !== 0x22 && b !== Mark.End; b = this.byte(++at)) text += String.fromCharCode(b);
      basic.pos = this.byte(at) === 0x22 ? at + 1 : at;
      return text;
    }
    if (c === 0x26) {
      basic.pos++;
      if (this.byte(basic.pos) === 0x48) basic.pos++;
      let digits = "";
      for (let ch = String.fromCharCode(this.byte(basic.pos)); /[0-9A-F]/.test(ch); ch = String.fromCharCode(this.byte(basic.pos))) {
        digits += ch;
        basic.pos++;
      }
      return fromHex(digits);
    }
    if (c === Mark.Line) {
      const v = fromInt((this.byte(basic.pos + 1) << 8) | this.byte(basic.pos + 2));
      basic.pos += 3;
      return v;
    }
    return syntax();
  }
  /** 名前 → {key, type}。長い名前も書けるが、見分けるのは初めの 2 文字（純正と同じ）。$ が付けば文字列。 @returns {{key: string, type: number}} */
  name() {
    const { basic } = this;
    let c = this.peek(),
      name = "";
    if (c < 0x41 || c > 0x5a) syntax();
    while ((c >= 0x41 && c <= 0x5a) || (c >= 0x30 && c <= 0x39)) {
      name += String.fromCharCode(c);
      c = this.byte(++basic.pos);
    }
    name = name.slice(0, 2);
    const type = c === Dollar ? Type.String : Type.Number;
    if (type === Type.String) basic.pos++;
    return { key: type === Type.String ? name + "$" : name, type };
  }
  /** 変数か配列の要素の場所。 @param {boolean} forStore 代入するためか。 @returns {import("./vars.js").Place} */
  variable(forStore) {
    const { basic } = this,
      { key, type } = this.name();
    if (this.byte(basic.pos) !== Open) {
      basic.cost += ms(forStore ? 0 : Time.variable);
      return { key, type, index: -1 };
    }
    basic.pos++;
    const indices = this.indices();
    basic.cost += ms(Time.element);
    return basic.vars.element(key, indices);
  }
  /** 「(」の後ろの添字の並びと「)」。 @returns {number[]} */
  indices() {
    const list = [];
    do list.push(this.integer(0, 255, Fault.Subscript));
    while (this.accept(Comma));
    this.expect(Close);
    return list;
  }

  // ---- 関数 ------------------------------------------------------------------------------------
  /** 関数の引数：符号と、値 1 つ。 */
  argument() {
    const c = this.peek();
    if (c !== 0x2b && c !== 0x2d) return this.value();
    this.basic.pos++;
    const v = this.plain(this.argument());
    return c === 0x2d ? negate(v) : v;
  }
  numberArgument() {
    return this.plain(this.argument());
  }
  stringArgument() {
    const v = this.argument();
    if (typeof v !== "string") throw new BasicError(Fault.Type);
    return v;
  }
  /** 「(数,数)」。 */
  pair() {
    this.expect(Open);
    const a = this.number();
    this.expect(Comma);
    const b = this.number();
    this.expect(Close);
    return [a, b];
  }
  /** 関数 1 つ。 @param {number} token */
  call(token) {
    const { basic, m } = this,
      plain = Plain.get(token);
    if (plain) return plain(this.numberArgument());
    const angular = Angular.get(token);
    if (angular) return angular(this.numberArgument(), basic.angle);
    switch (token) {
      case T.PI:
        return math.pi();
      case T.RND:
        return this.random(this.numberArgument());
      case T.PEEK:
        return fromInt(m.r8(toInt(this.numberArgument(), -32768, 65535) & 0xffff));
      case T.INP:
        return fromInt(m.portRead(toInt(this.numberArgument(), 0, 255)));
      case T.POINT: {
        const [x, y] = this.pair().map(v => toInt(v, -32768, 32767));
        basic.cost += ms(2.7); // 純正 ROM で測った時間に合わせる
        return fromInt(m.screen.point(x, y)); // 画面の外は -1（実機と同じ）
      }
      case T.FRE:
        return fromInt(basic.program.free);
      case T.NCR:
        return math.ncr(...this.pair());
      case T.NPR:
        return math.npr(...this.pair());
      case T.POL:
      case T.REC:
        return this.coordinates(token);
      case T.MDF:
        return round(this.numberArgument());
      default:
        return this.textCall(token);
    }
  }
  /** 文字列を受け取るか返す関数。 */
  textCall(token) {
    const { m } = this;
    switch (token) {
      case T.ASC: {
        const s = this.stringArgument();
        return fromInt(s ? s.charCodeAt(0) : 0);
      }
      case T.LEN:
        return fromInt(this.stringArgument().length);
      case T.VAL:
        return readNumber(this.stringArgument()).num;
      case T.VDEG:
        return vdeg(this.stringArgument());
      case T.CHR$:
        return String.fromCharCode(toInt(this.numberArgument(), 0, 255));
      case T.STR$:
        return numberText(this.numberArgument()).replace(/\.$/, "");
      case T.HEX$:
        return hexText(this.numberArgument());
      case T.DMS$:
        return dmsText(this.numberArgument());
      case T.INKEY$: {
        const key = m.keys.inkey();
        return key ? String.fromCharCode(key) : "";
      }
      case T.LEFT$:
      case T.RIGHT$: {
        this.expect(Open);
        const s = this.string();
        this.expect(Comma);
        const n = this.integer(0, 255);
        this.expect(Close);
        return token === T.LEFT$ ? s.slice(0, n) : s.slice(Math.max(0, s.length - n));
      }
      case T.MID$: {
        this.expect(Open);
        const s = this.string();
        this.expect(Comma);
        const from = this.integer(1, 255);
        let n = 255;
        if (this.accept(Comma)) n = this.integer(0, 255);
        this.expect(Close);
        return s.substr(from - 1, n);
      }
      default:
        return syntax();
    }
  }
  /** POL、REC：答えは変数 Y と Z にも入る（説明書）。 */
  coordinates(token) {
    const { vars } = this.basic,
      [a, b] = this.pair(),
      put = (key, v) => vars.set({ key, type: Type.Number, index: -1 }, v);
    if (token === T.POL) {
      const { r, angle } = math.pol(a, b, this.basic.angle);
      put("Y", r);
      put("Z", angle);
      return r;
    }
    const { x, y } = math.rec(a, b, this.basic.angle);
    put("Y", x);
    put("Z", y);
    return x;
  }
  /**
   * RND x：0 ≤ x < 1 なら 0〜1 の実数、1 以上なら 1〜x（整数でなければ x を切り上げた数）の整数（説明書）。
   * @param {import("./num.js").Num} x
   */
  random(x) {
    let s = this.seed || 0x1ca52f35;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s;
    const share = round(divide(normal(false, BigInt(s >>> 0), 0), normal(false, 1n << 32n, 0)));
    if (x.zero || x.neg || x.e < 0) return share.zero ? normal(false, 1n, -10) : share;
    const most = negate(floor(negate(x)));
    return add(floor(multiply(share, most)), fromInt(1));
  }
  /** 乱数の初めを変える（RANDOMIZE）。 */
  randomize() {
    this.seed = (this.seed ^ Math.imul(this.m.cycles | 1, 0x9e3779b1) ^ this.m.reg(R.HL)) | 0;
  }
}

/** 度と秒の記号（文字コード DFh、F8h。純正の DMS$ の答えで見た字）。 */
const Degree = "\xdf",
  Seconds = "\xf8";
/** VDEG：「度°分'秒"」の文字列 → 度。 @param {string} s */
function vdeg(s) {
  const found = /^\s*(-?)([0-9.]*)(?:\xdf([0-9.]*)(?:'([0-9.]*)["\xf8]?)?)?/.exec(s),
    part = t => readNumber(t ?? "").num,
    r = add(add(part(found[2]), divide(part(found[3]), fromInt(60))), divide(part(found[4]), fromInt(3600)));
  return found[1] ? negate(r) : r;
}
/** DMS$：度 → 「度°分'秒"」の文字列。 @param {import("./num.js").Num} a */
function dmsText(a) {
  const v = absolute(a),
    d = truncate(v),
    minutes = multiply(subtract(v, d), fromInt(60)),
    m = truncate(minutes),
    s = round(multiply(subtract(minutes, m), fromInt(60))),
    plain = n => numberText(n).replace(/\.$/, "");
  return `${a.neg ? "-" : ""}${plain(d)}${Degree}${plain(m).padStart(2, "0")}'${plain(s).padStart(2, "0")}${Seconds}`;
}
