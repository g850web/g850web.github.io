// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体のキー：行列の走査、SHIFT・2ndF、CAPS、ローマ字かな、くり返し。
//
// キーを見るたびに行列を読み、押されたキーを並び（events）に入れる。キーの番号は、行列の位置の番号 + 1
// （公開資料の「BIOS のキーの値」と同じ。SHIFT を押していれば 80h を足す）。読むほうは、それを文字か操作の名前にする。
import { codesOf } from "./bytes.js";
import { PowerOff, Tick, ms } from "./cpu.js";
import { Symbol, Work } from "./screen.js";
import { Names } from "../keyboard.js";

/** キーの番号（keyboard.js の Names の添字）。 */
const K = Object.fromEntries(Names.map((name, code) => [name, code]).filter(([name]) => name));
/** 押したままのキーをくり返すまでと、くり返す間隔（サイクル）。 */
const RepeatDelay = ms(600),
  RepeatRate = ms(80);
/** 並びに入れておけるキーの数。 */
const MostEvents = 15;
const Vowels = [0x41, 0x49, 0x55, 0x45, 0x4f]; // A I U E O
const [N, M] = [0x4e, 0x4d];
const SmallTsu = 0xaf,
  KanaN = 0xdd;

/** SHIFT（または 2ndF）で打つ文字（ケースのキーの上の印字）。 */
const ShiftChars = {
  ...Object.fromEntries([..."QWERTYUIOP"].map((c, i) => [c, '!"#$%&\'<>@'[i]])),
  ...Object.fromEntries([..."ASDFGHJK"].map((c, i) => [c, "[]{}\\|~_"[i]])),
  L: "=",
  ";": ":",
  ",": "?",
  7: "\xdf",
  8: "'",
  9: "\xf8",
  "=": "E",
};
/** SHIFT（または 2ndF）で打つ語。 */
const ShiftWords = { Z: "INPUT", X: "PRINT", C: "CONT", V: "RUN", B: "LIST", N: "SAVE", M: "LOAD", PI: "RND" };
/** 関数のキーが打つ語：[ふつう, SHIFT か 2ndF]。 */
const FunctionWords = {
  PI: ["PI", "RND"],
  NPR: ["NPR", "NCR"],
  DEG: ["DEG", "DMS"],
  SQRT: ["SQR", "CUR"],
  "x²": ["SQU", "CUB"],
  "^": ["^", "POL"],
  "(": ["(", "REC"],
  ")": [")", ""],
  "1/x": ["RCP", "FACT"],
  SIN: ["SIN", "ASN"],
  COS: ["COS", "ACS"],
  TAN: ["TAN", "ATN"],
  LN: ["LN", "EXP"],
  LOG: ["LOG", "TEN"],
};
/** 文字を打たず、操作として返すキー。 */
const Actions = new Set(
  ["BASIC", "TEXT", "CONST", "ANS", "OFF", "DOWN", "UP", "LEFT", "RIGHT", "ENTER", "BS", "INS", "TAB"]
    .concat(["CLS", "MDF", "R-CM", "M+", "FSE"]),
);

/**
 * ローマ字かなの表：子音（1〜2 文字）と、ア〜オ段のカナ 3 バイトずつ。終わりは FFh。
 * PokeComE500Web の内蔵の本体の表と同じ。
 */
const KanaRows = Uint8Array.from(
  (
    "0000B10000B20000B30000B40000B500004B00B60000B70000B80000B90000BA00004300B60000B20000B80000B40000BA00005100B8A700B8A800B8" +
    "0000B8AA00B8AB005300BB0000BC0000BD0000BE0000BF00005400C00000C10000C20000C30000C400004E00C50000C60000C70000C80000C9000048" +
    "00CA0000CB0000CC0000CD0000CE00004600CCA700CCA800CC0000CCAA00CCAB004D00CF0000D00000D10000D20000D300005900D40000B20000D500" +
    "00B2AA00D600005200D70000D80000D90000DA0000DB00004C00D70000D80000D90000DA0000DB00005700DC0000B20000B30000B40000A600005800" +
    "B10000B20000B30000B40000B500004700B6DE00B7DE00B8DE00B9DE00BADE005A00BBDE00BCDE00BDDE00BEDE00BFDE004A00BCDEACBCDE00BCDEAD" +
    "BCDEAABCDEAE4400C0DE00C1DE00C2DE00C3DE00C4DE004200CADE00CBDE00CCDE00CDDE00CEDE005000CADF00CBDF00CCDF00CDDF00CEDF005600B3" +
    "DEA7B3DEA8B3DE00B3DEAAB3DEAB4348C1AC00C10000C1AD00C1AA00C1AE005348BCAC00BC0000BCAD00BCAA00BCAE004448C3DEACC3DEA8C3DEADC3" +
    "DEAAC3DEAE5453C2A700C2A800C20000C2AA00C2AB004757B8DEDCB8DEA8B8DEA9B8DEAAB8DEAB5157B8DC00B8A800B8A900B8AA00B8AB004259CBDE" +
    "ACCBDEA8CBDEADCBDEAACBDEAE4359C1AC00C1A800C1AD00C1AA00C1AE004459C1DEACC1DEA8C1DEADC1DEAAC1DEAE4759B7DEACB7DEA8B7DEADB7DE" +
    "AAB7DEAE4859CBAC00CBA800CBAD00CBAA00CBAE004A59BCDEACBCDEA8BCDEADBCDEAABCDEAE4B59B7AC00B7A800B7AD00B7AA00B7AE004C59D8AC00" +
    "D8A800D8AD00D8AA00D8AE004D59D0AC00D0A800D0AD00D0AA00D0AE004E59C6AC00C6A800C6AD00C6AA00C6AE005059CBDFACCBDFA8CBDFADCBDFAA" +
    "CBDFAE5259D8AC00D8A800D8AD00D8AA00D8AE005359BCAC00BCA800BCAD00BCAA00BCAE005459C1AC00C1A800C1AD00C1AA00C1AE005A59BCDEACBC" +
    "DEA8BCDEADBCDEAABCDEAEFF"
  )
    .match(/../g)
    .map(h => parseInt(h, 16)),
);

/**
 * 小さいカナ（小さい字がなければそのまま）。
 * @param {number} code カナ。
 * @returns {number}
 */
function smallKana(code) {
  if (code >= 0xb1 && code <= 0xb5) return code - 0x0a;
  if (code === 0xc2) return SmallTsu;
  return code >= 0xd4 && code <= 0xd6 ? code - 0x28 : code;
}

/**
 * 読んだキー。
 * @typedef {{ch: number} | {key: string, shift: boolean}} Key ch：文字コード。key：操作の名前（Names の名前）。
 */

/** キーボード。 */
export class Keys {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
    this.reset();
  }
  /** 初めの状態にする（CAPS は点けたまま）。 */
  reset() {
    /** 前に見たときの行列。 */
    this.rows = new Uint8Array(10);
    /** 押されたキー（番号と、SHIFT を押していたか）。 */
    this.events = [];
    this.repeat = 0; // くり返している番号（0 はなし）
    this.repeatAt = 0; // 次にくり返すときのサイクル数
    /** 2ndF を押したか（次のキーに働く）。 */
    this.second = false;
    /** 打ったことにする文字（関数のキーの語、カナの処理）。 */
    this.feed = [];
    this.kana = []; // ためている子音
    /** ON/BRK が押された。 */
    this.broken = false;
    this.breakDown = false;
    this.small = false;
  }
  /** 保存する状態。 */
  state() {
    const { events, second, feed, kana, broken, small } = this;
    return { events, second, feed, kana, broken, small };
  }
  /** 保存した状態に戻す。 */
  restore(state) {
    this.reset();
    Object.assign(this, state);
    this.rows.set(this.m.keyState().subarray(0, 10)); // 押したままのキーを、押したことにしない
  }

  // ---- 走査 ------------------------------------------------------------------------------------
  /** 行列を見て、新しく押されたキーを並びに入れる。 */
  scan() {
    const state = this.m.keyState(),
      shift = state[11] !== 0;
    if (state[10] && !this.breakDown) {
      this.broken = true;
      this.feed = [];
    }
    this.breakDown = state[10] !== 0;
    for (let row = 0; row < 10; row++) {
      const now = state[row],
        changed = now ^ this.rows[row];
      if (!changed) continue;
      this.rows[row] = now;
      for (let bit = 0; bit < 8; bit++) {
        if (!(changed & (1 << bit))) continue;
        const code = row * 8 + bit + 1;
        if (now & (1 << bit)) {
          this.add(code, shift);
          this.repeat = code;
          this.repeatAt = this.m.cycles + RepeatDelay;
        } else if (this.repeat === code) this.repeat = 0;
      }
    }
    if (this.repeat && this.m.cycles >= this.repeatAt) {
      this.repeatAt = this.m.cycles + RepeatRate;
      if (!this.events.length) this.add(this.repeat, shift);
    }
  }
  /** 並びの後ろに入れる（いっぱいなら捨てる）。 */
  add(code, shift) {
    if (this.events.length < MostEvents) this.events.push({ code, shift });
  }
  /** ためたキーを捨てる。 */
  flush() {
    this.events = [];
    this.feed = [];
  }
  /** ON/BRK が押されていたら、印を消して true。 */
  takeBreak() {
    const { broken } = this;
    this.broken = false;
    return broken;
  }
  /**
   * 押されているキーの番号（公開資料の「BIOS のキーの値」）。SHIFT を押していれば 80h を足す。
   * @returns {number} 押されていなければ 0、2 つ以上なら 52h。
   */
  pressed() {
    const state = this.m.keyState();
    let found = 0;
    for (let row = 0; row < 10; row++) {
      const bits = state[row];
      if (!bits) continue;
      if (found || bits & (bits - 1)) return 0x52;
      found = row * 8 + Math.log2(bits) + 1;
    }
    return found && state[11] ? found | 0x80 : found;
  }

  /**
   * キーコードの文字（INKEY$ と ROM のキーコードの変換）。CAPS に従う。
   * @param {number} code キーの番号（1〜80）。
   * @param {boolean} shift SHIFT を押していたか。
   * @returns {number} 文字にならないキーは 0。
   */
  charOf(code, shift) {
    const name = Names[code] ?? "";
    if (name === "SPACE") return 0x20;
    if (name === "ENTER") return 0x0d;
    if (name.length !== 1) return 0;
    if (shift) return ShiftChars[name]?.charCodeAt(0) ?? 0;
    const a = name.charCodeAt(0);
    return a >= 0x41 && a <= 0x5a && !this.capsOn ? a | 0x20 : a;
  }
  /** INKEY$：今押されているキーの文字（なければ 0）。 */
  inkey() {
    const code = this.pressed();
    return code && code !== 0x52 ? this.charOf(code & 0x7f, (code & 0x80) !== 0) : 0;
  }

  // ---- 文字として読む --------------------------------------------------------------------------
  /**
   * 待たずに 1 つ読む。
   * @returns {Key | null}
   */
  poll() {
    for (;;) {
      if (this.feed.length) return { ch: this.feed.shift() };
      const event = this.events.shift();
      if (!event) return null;
      const key = this.translate(event);
      if (key) return key;
    }
  }
  /**
   * 1 つ読む（押されるまで待つ）。OFF キーなら電源を切り、入ってから続ける。
   * @param {{off?: boolean, brk?: boolean, idle?: () => void}} [mode] off：OFF キーも返す。brk：ON/BRK を
   *   {key: "BREAK"} として返す。idle：待つ間、毎回呼ぶ関数（カーソルの点滅）。
   * @returns {Generator<unknown, Key>}
   */
  *get(mode = {}) {
    for (;;) {
      if (mode.brk && this.takeBreak()) return { key: "BREAK", shift: false };
      const key = this.poll();
      if (key && !("key" in key && key.key === "OFF" && !mode.off)) return key;
      if (key) {
        yield* this.powerOff();
        continue;
      }
      mode.idle?.();
      yield Tick;
    }
  }
  /** 電源を切り、ON/BRK で入るまで待つ（ON で入ると、コアが RESET と同じに起動し直す）。 */
  *powerOff() {
    this.m.basic.answer = null;
    yield PowerOff;
  }
  /**
   * 押されたキーを、文字か操作にする。
   * @param {{code: number, shift: boolean}} event
   * @returns {Key | null} 何も出ないキーは null。
   */
  translate({ code, shift }) {
    const name = Names[code],
      second = shift || this.second;
    if (name === "2ndF") {
      this.second = !this.second;
      this.m.screen.symbol(Symbol.Second, this.second);
      return null;
    }
    if (this.second) {
      this.second = false;
      this.m.screen.symbol(Symbol.Second, false);
    }
    if (name === "CAPS") {
      this.lock(0x02, !this.capsOn);
      return null;
    }
    if (name === "KANA") {
      if (second && this.kanaOn) {
        this.small = !this.small;
        this.lock(0x04, true); // 表示シンボル「小」を書き直す
      } else {
        this.kana = [];
        this.small = false;
        this.lock(0x04, !this.kanaOn);
      }
      return null;
    }
    if (Actions.has(name)) return this.cookAction(name, second);
    if (name in FunctionWords) return this.word(FunctionWords[name][second ? 1 : 0]);
    if (second && name in ShiftWords) return this.word(ShiftWords[name]);
    if (name === "SPACE") return this.cook(0x20);
    if (name.length !== 1) return null;
    if (second) {
      if (name in ShiftChars) return this.cook(ShiftChars[name].charCodeAt(0));
      if ("0.1".includes(name)) return null;
    }
    return this.cook(name.charCodeAt(0));
  }
  /** 語を打ったことにする。 @param {string} text */
  word(text) {
    if (!text) return null;
    this.dropKana();
    this.feed.push(...codesOf(text));
    return { ch: this.feed.shift() };
  }
  /** 操作のキー。カナの子音はここで捨てる。 */
  cookAction(name, shift) {
    this.dropKana();
    return { key: name, shift };
  }
  /** CAPS が点いているか。 */
  get capsOn() {
    return (this.m.r8(Work.Lock) & 0x02) !== 0;
  }
  /** カナが点いているか。 */
  get kanaOn() {
    return (this.m.r8(Work.Lock) & 0x04) !== 0;
  }
  /** CAPS・カナを点ける・消す（7901h と表示シンボル）。 @param {number} bit @param {boolean} on */
  lock(bit, on) {
    const { m } = this,
      value = (m.r8(Work.Lock) & ~bit) | (on ? bit : 0) | 1;
    m.w8(Work.Lock, value);
    m.screen.symbol(Symbol.Caps, (value & 2) !== 0);
    m.screen.symbol(Symbol.Kana, (value & 4) !== 0);
    m.screen.symbol(Symbol.Small, this.small && (value & 4) !== 0);
  }

  // ---- CAPS とカナ -----------------------------------------------------------------------------
  /**
   * 打った文字に CAPS とカナを働かせる。
   * @param {number} a 文字コード。
   * @returns {Key | null} 文字を feed に入れたときは、その初めの文字。
   */
  cook(a) {
    const letter = a >= 0x41 && a <= 0x5a;
    if (!this.kanaOn) return { ch: letter && !this.capsOn ? a | 0x20 : a };
    if (letter) this.romaji(a);
    else this.flushKana(a === 0x2c ? 0xa4 : a === 0x2e ? 0xa1 : a === 0x2d ? 0xb0 : a);
    return this.feed.length ? { ch: this.feed.shift() } : null;
  }
  /** ためた子音を捨てる。 */
  dropKana() {
    this.kana = [];
  }
  /** 文字を出す。ためているのが N か M なら、先に「ン」を出す。 @param {number} code */
  flushKana(code) {
    const n = this.kana.length === 1 && (this.kana[0] === N || this.kana[0] === M);
    this.dropKana();
    this.feed.push(...(n ? [KanaN, code] : [code]));
  }
  /** 子音の並びの行（ア〜オ段のカナ 3 バイトずつ。なければ null）。 */
  kanaRow([first = 0, second = 0]) {
    for (let at = 0; KanaRows[at] !== 0xff; at += 17)
      if (KanaRows[at] === first && KanaRows[at + 1] === second) return KanaRows.subarray(at + 2, at + 17);
    return null;
  }
  /** カナの入力の英字。 @param {number} letter */
  romaji(letter) {
    const vowel = Vowels.indexOf(letter);
    if (vowel >= 0) {
      const row = this.kanaRow(this.kana);
      let out = row ? [...row.subarray(vowel * 3, vowel * 3 + 3)].filter(Boolean) : [];
      if (out.length === 1 && this.small) out = [smallKana(out[0])];
      this.dropKana();
      this.feed.push(...out);
      return;
    }
    const [first] = this.kana,
      nasal = first === N || first === M;
    if (this.kana.length === 1 && this.kanaRow([first, letter])) this.kana.push(letter);
    else {
      if (this.kana.length === 1 && (nasal || first === letter)) this.feed.push(nasal ? KanaN : SmallTsu);
      this.kana = [letter];
    }
  }

  // ---- 打ったことにする ------------------------------------------------------------------------
  /** 読んだキーを戻す（次に、もう一度返る）。 @param {Key} key */
  unget(key) {
    if ("ch" in key) this.feed.unshift(key.ch);
    else this.events.unshift({ code: K[key.key], shift: key.shift });
  }
}
