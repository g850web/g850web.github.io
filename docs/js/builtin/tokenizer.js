// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の中間コード：打った行を中間コードにし、中間コードを LIST の形に戻す。
//
// 純正の ROM に行を打ち込み、RAM を PEEK して確かめた形：キーワードは FEh と番号、数は文字のまま、飛び先の行番号は
// 1Fh と 2 バイト（上の桁が先）。キーワードの直後の空白と、キーワードの直前の空白は 1 つ捨てる。ELSE と「'」の前には
// 「:」が入る。REM と DATA の後ろ、文字列の中は、打ったまま。
import { upper } from "./bytes.js";
import { BasicError, Fault } from "./errors.js";
import { parse } from "./num.js";
import { Abbreviations, Keywords } from "./tables.js";

/** 中間コードの印。 */
export const Mark = { Keyword: 0xfe, Line: 0x1f, End: 0x0d };
/** 処理の中で名前で使うキーワードの番号。 */
export const T = Object.fromEntries(Keywords.map(([name, token]) => [name, token]));

/** 1 行の中間コードの長さの上限（終わりの 0Dh を含まない。長さのバイトに 0Dh の分も入るので 254）。 */
const MostTokens = 254;
/** 行番号の上限。 */
export const LastLine = 65279;

/** 後ろに飛び先の行番号が来るキーワード（RUN と LIST の後ろの数は文字のまま）。 */
const LineWords = new Set(["GOTO", "GOSUB", "THEN", "ELSE", "RESTORE"].map(name => T[name]));
/** 後ろに *ラベル を書けるキーワード（行番号は式として読む）。 */
const LabelWords = new Set(["RUN", "LIST"].map(name => T[name]));
const isDigit = c => c >= "0" && c <= "9";
const isLetter = c => c >= "A" && c <= "Z";
const isHex = c => isDigit(c) || (c >= "A" && c <= "F");
/**
 * キーワードの表を引きやすい形にする。初めの文字ごとにまとめ、長いものから調べる（INPUT を INP より先に）。
 * @param {[string, number][]} keywords 名前と番号（ROM を使うときは、その ROM の表：core.js の romKeywords）。
 */
export function wordTable(keywords) {
  const byLetter = new Map();
  for (const [name, token] of [...keywords].sort((a, b) => b[0].length - a[0].length)) {
    if (!byLetter.has(name[0])) byLetter.set(name[0], []);
    byLetter.get(name[0]).push([name, token]);
  }
  return { byLetter, byName: new Map(keywords), names: new Map(keywords.map(([name, token]) => [token, name])) };
}
/** PC-G850 の表（ROM なしの本体と、PC-G850 系の ROM）。 */
const G850Words = wordTable(Keywords);
/** ROM の表ごとに作った引きやすい形。 */
const Tables = new WeakMap();
/** @param {[string, number][] | undefined} keywords */
function tableOf(keywords) {
  if (!keywords) return G850Words;
  if (!Tables.has(keywords)) Tables.set(keywords, wordTable(keywords));
  return Tables.get(keywords);
}

/**
 * 並びの at の所のキーワード（「P.」のような省略形も）を探す。
 * @param {string} s @param {number} at @param {ReturnType<typeof wordTable>} table
 * @returns {{token: number, length: number} | null}
 */
function keywordAt(s, at, table) {
  const [letters] = /^[A-Z]*/.exec(upper(s.slice(at, at + 10)));
  if (s[at + letters.length] === ".") {
    const known = Abbreviations[letters],
      name = table.byName.has(known) ? known : shortest(letters, table);
    if (name) return { token: table.byName.get(name), length: letters.length + 1 };
  }
  for (const [name, token] of table.byLetter.get(upper(s[at])) ?? [])
    if (upper(s.slice(at, at + name.length)) === name) return { token, length: name.length };
  return null;
}
/** その文字で始まる、一番短いキーワード。 @param {string} letters @param {ReturnType<typeof wordTable>} table */
function shortest(letters, table) {
  if (!letters) return null;
  return table.byLetter.get(letters[0])?.findLast(([name]) => name.startsWith(letters))?.[0] ?? null;
}

/** 打った行を中間コードにする作業。 */
class Maker {
  /** @param {string} s 行（1 文字が本体の 1 バイト）。 @param {ReturnType<typeof wordTable>} table */
  constructor(s, table) {
    this.s = s;
    this.table = table;
    this.at = 0;
    this.out = [];
    this.refs = false; // 行番号が続いてよい所か
    this.name = false; // 直前が名前の文字か
    this.afterWord = false; // 直前がキーワードか
    this.labelNext = false; // *ラベル が続いてよい所か（RUN、LIST の後ろ）
  }
  emit(...codes) {
    this.out.push(...codes);
    if (this.out.length > MostTokens) throw new BasicError(Fault.Buffer);
  }
  /** 行の中身を中間コードにする。 @returns {number[]} */
  body() {
    while (this.at < this.s.length) this.next(this.s[this.at]);
    return this.out;
  }
  /** 1 つ進める。 @param {string} c 今の文字。 */
  next(c) {
    if (c === " ") {
      this.space();
      return;
    }
    const labelNext = this.labelNext;
    this.afterWord = this.labelNext = false;
    if (this.refs && !(c === "," || isDigit(c) || c === "*")) this.refs = false;
    const u = upper(c);
    if (c === "'") this.note();
    else if (c === '"') this.string();
    else if (c === "&") {
      this.name = false;
      this.char("&");
      if (upper(this.s[this.at] ?? "") === "H") this.char("H");
      while (isHex(upper(this.s[this.at] ?? ""))) this.char(upper(this.s[this.at]));
    } else if (c === "*" && (this.refs || this.out.every(code => code === 0x20) || labelNext)) this.label();
    else if (isDigit(c) || (c === "." && !this.name)) {
      if (this.name) this.char(c);
      else if (!(this.refs && this.lineAhead())) this.number();
    } else if (isLetter(u)) {
      const word = this.name ? null : keywordAt(this.s, this.at, this.table);
      if (word) this.keyword(word);
      else {
        this.char(u);
        this.name = true;
      }
    } else {
      this.name = false;
      this.char(u);
    }
  }
  char(c) {
    this.at++;
    this.emit(c.charCodeAt(0));
  }
  /** 空白：キーワードの直後の 1 つは捨て、ほかは残す（行の終わりの空白は捨てる）。 */
  space() {
    this.name = false;
    if (!this.s.slice(this.at).trim()) {
      this.at = this.s.length;
      return;
    }
    this.at++;
    if (this.afterWord) {
      this.afterWord = false;
      return;
    }
    this.emit(0x20);
  }
  /** 直前の空白を 1 つ捨てる（キーワードの前）。 */
  dropSpace() {
    if (this.out.at(-1) === 0x20) this.out.pop();
  }
  /** 数：文字のまま（大文字にして）写す。 */
  number() {
    const found = parse(this.s, this.at);
    if (!found) {
      this.char(this.s[this.at]);
      return;
    }
    while (this.at < found.end) this.char(upper(this.s[this.at]));
  }
  /** 飛び先の行番号として読めれば、出して true。 */
  lineAhead() {
    const [digits] = /^[0-9]+/.exec(this.s.slice(this.at)),
      rest = this.s.slice(this.at + digits.length).trimStart();
    if (!/^($|[:,']|ELSE)/i.test(rest)) {
      this.refs = false;
      return false;
    }
    const n = Number(digits);
    if (n < 1 || n > LastLine) throw new BasicError(Fault.IllegalLine);
    this.at += digits.length;
    this.emit(Mark.Line, n >> 8, n & 0xff);
    return true;
  }
  /** *ラベル：名前の文字をそのまま写す（中のキーワードは探さない）。 */
  label() {
    this.char("*");
    while (/[A-Z0-9]/.test(upper(this.s[this.at] ?? ""))) this.char(upper(this.s[this.at]));
    this.name = false;
  }
  /** 文字列をそのまま写す。 */
  string() {
    this.name = false;
    const close = this.s.indexOf('"', this.at + 1);
    this.copy(close < 0 ? this.s.length : close + 1);
  }
  copy(end) {
    for (; this.at < end; this.at++) this.emit(this.s.charCodeAt(this.at));
  }
  /** 文の区切りの「:」を入れる（もうあれば入れない）。 */
  separate() {
    if (this.out.length && this.out.at(-1) !== 0x3a) this.emit(0x3a);
    else if (!this.out.length) this.emit(0x3a);
  }
  /** ' の注釈。 */
  note() {
    this.at++;
    this.separate();
    this.emit(0x27);
    this.copy(this.s.length);
  }
  /** キーワード。 */
  keyword({ token, length }) {
    this.at += length;
    this.dropSpace();
    if (token === T.ELSE) this.separate();
    this.emit(Mark.Keyword, token);
    this.name = false;
    this.afterWord = true;
    this.refs = LineWords.has(token);
    this.labelNext = LabelWords.has(token);
    if (token === T.REM) {
      if (this.s[this.at] === " ") this.at++;
      this.copy(this.s.length);
    } else if (token === T.DATA) this.data();
  }
  /** DATA の中身：文字列の外の「:」まで、そのまま。 */
  data() {
    this.afterWord = false;
    if (this.s[this.at] === " ") this.at++;
    while (this.at < this.s.length && this.s[this.at] !== ":")
      if (this.s[this.at] === '"') this.string();
      else this.copy(this.at + 1);
  }
}

/**
 * 打った行を中間コードにする。
 * @param {string} line 行（1 文字が本体の 1 バイト）。
 * @param {boolean} numbered 数字で始まれば、行番号として読むか。
 * @param {[string, number][]} [keywords] キーワードの表（省けば PC-G850 の表）。
 * @returns {{number: number | null, body: number[]}} number：行番号。body：中間コード（終わりの 0Dh はない）。
 * @throws {BasicError}
 */
export function tokenize(line, numbered, keywords) {
  const table = tableOf(keywords),
    found = numbered && /^ *([0-9]+):?/.exec(line); // LIST の形（「10:」）を直して入れることもある
  if (!found) return { number: null, body: new Maker(line.trimStart(), table).body() };
  const number = lineNumber(found[1]),
    maker = new Maker(line.slice(found[0].length), table);
  maker.afterWord = true; // 行番号の後ろの空白は 1 つだけ捨てる
  return { number, body: maker.body() };
}
/** 数字の並び → 行番号。 @param {string} digits */
export function lineNumber(digits) {
  const n = Number(digits);
  if (n < 1 || n > LastLine) throw new BasicError(Fault.IllegalLine);
  return n;
}

// ---- LIST の形 ---------------------------------------------------------------------------------
/**
 * 中間コードを LIST の形の文字にする。キーワードの前には「:」の後ろでなければ空白を、後ろにはいつも空白を入れる
 * （ELSE と「'」の前の「:」は出さない）。純正の ROM の LIST の表示と同じ。
 * @param {ArrayLike<number>} body 中間コード。
 * @param {[string, number][]} [keywords] キーワードの表（省けば PC-G850 の表）。
 * @returns {string}
 */
export function listing(body, keywords) {
  const { names } = tableOf(keywords);
  let text = "",
    spaced = false; // キーワードの後ろの空白を出したところか
  for (let at = 0; at < body.length;) {
    const code = body[at];
    if (code === Mark.Keyword) {
      if (text && !text.endsWith(":") && !spaced) text += " ";
      spaced = true;
      text += names.get(body[at + 1]) ?? "?";
      at += 2;
      if (at < body.length) text += " ";
      if (body[at - 1] === T.REM) {
        text += textOfCodes(body, at, body.length);
        break;
      }
      continue;
    }
    spaced = false;
    if (code === Mark.Line) {
      text += String((body[at + 1] << 8) | body[at + 2]);
      at += 3;
    } else if (code === 0x3a && (body[at + 1] === 0x27 || (body[at + 1] === Mark.Keyword && body[at + 2] === T.ELSE))) {
      at++;
      if (body[at] === 0x27) {
        text += textOfCodes(body, at, body.length);
        break;
      }
    } else {
      text += String.fromCharCode(code);
      at++;
    }
  }
  return text;
}
const textOfCodes = (body, from, to) => String.fromCharCode(...Array.prototype.slice.call(body, from, to));

/**
 * 中間コードの中の要素を順に取り出す（文字列と注釈は 1 つにまとめる）。
 * @param {ArrayLike<number>} body
 * @yields {{code: number, at: number, size: number, token: number}} token：キーワードの番号（ほかは -1）。
 */
export function* elements(body, from = 0, end = body.length) {
  for (let at = from; at < end;) {
    const code = body[at];
    let size = 1,
      token = -1;
    if (code === Mark.Keyword) {
      size = 2;
      token = body[at + 1];
    } else if (code === Mark.Line) size = 3;
    else if (code === 0x22) {
      let close = at + 1;
      while (close < end && body[close] !== 0x22) close++;
      size = close + 1 - at;
    }
    yield { code, at, size, token };
    at += size;
    if (token === T.REM || code === 0x27) return; // 注釈は終わりまで文字
    if (token === T.DATA) {
      for (let quoted = false; at < end && (quoted || body[at] !== 0x3a); at++) if (body[at] === 0x22) quoted = !quoted;
    }
  }
}
