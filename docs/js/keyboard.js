// SPDX-License-Identifier: GPL-2.0-or-later
// 本体のキーの名前とキーコード、キー入力の待ち行列。Windows 版の Keyboard.cs と KeyInput.cs にあたる。

/**
 * キーの名前（添字がキーコード。g800 のキー番号 GKEY_* の順。0 は使わない。1〜80 が行列、81 が ON/BREAK、82 が SHIFT）。
 * 名前は Windows 版の Keyboard.Names と同じ。
 */
export const Names = [
  "",
  ..."OFF Q W E R T Y U A S D F G H J K Z X C V B N M , BASIC TEXT CAPS KANA TAB SPACE".split(" "),
  ..."DOWN UP LEFT RIGHT ANS 0 . = + ENTER L ; CONST 1 2 3 - M+ I O INS 4 5 6 * R-CM".split(" "),
  ..."P BS PI 7 8 9 / ) NPR DEG SQRT x² ^ ( 1/x MDF 2ndF SIN COS LN LOG TAN FSE CLS ON/BRK SHIFT".split(" "),
];
/** キーの名前 → キーコード。 */
export const Codes = {};
Names.forEach((name, code) => {
  if (name) Codes[name] = code;
});

/**
 * キーコード → キーの名前。
 * @param {number} code キーコード。
 * @returns {string} Names の名前（範囲の外なら ""）。
 */
export const NameOf = code => Names[code] ?? "";

/** SHIFT を押して入力する文字と、その元のキー（ケースのキーの上に印字された文字）。 */
export const Shifted = {
  "!": "Q",
  '"': "W",
  "#": "E",
  $: "R",
  "%": "T",
  "&": "Y",
  "'": "U",
  "<": "I",
  ">": "O",
  "@": "P",
  "[": "A",
  "]": "S",
  "{": "D",
  "}": "F",
  "\\": "G",
  "|": "H",
  "~": "J",
  _: "K",
  ":": ";",
  "?": ",",
  "¥": "G",
  "¦": "H",
};

// どれも、その操作を本体へ送ってから次の操作を送るまでに待つサイクル数（8MHz。Windows 版の KeyInput と同じ）。
// 押す・離すはそれぞれ約 30ms（ROM のキーの読み取りに足りる長さ）。BASIC・TEXT はモードが変わるので長めに待つ。
export const KeyDownCycles = 270000, // キーを押したあと
  KeyUpCycles = 270000, // キーを離したあと
  ModeSettleCycles = 1800000, // モードが変わるキー（BASIC・TEXT）を離したあと、さらに待つ分
  EnterSettleCycles = 900000, // ENTER のあと、ROM が行をしまう間
  ModifierCycles = 90000, // 画面で押したままにした SHIFT を離したあと
  ShiftLeadCycles = 180000, // 一緒に押す SHIFT を押したあと（そのキーを押す前）
  ShiftTailCycles = 180000, // 一緒に押した SHIFT を離したあと
  PollCycles = 400000; // when() で本体の様子を調べる間（50ms）

/**
 * 1文字に当たる本体のキーと、一緒に押す SHIFT（なければ -1）。なければ null。
 * 英字は大文字・小文字とも同じキー（SHIFT なし）。どちらが入るかは本体の CAPS の状態で決まる。
 * PC-E200・E220 の = は SHIFT+L、PC-E220 の ^ は G850 の √ の位置のキー（core.equalsOnL・powerOnSqrt）。
 * @param {string} ch 1文字。空白は SPACE のキーになる。
 * @param {{equalsOnL?: boolean, powerOnSqrt?: boolean} | null} [core] 打つ先の本体（省けば PC-G850 の並び）。
 * @returns {{code: number, modifier: number} | null} code：キーコード、modifier：一緒に押すキーのキーコード
 *   （SHIFT か -1）。本体のキーで打てない文字なら null。
 */
export function characterKey(ch, core) {
  if (ch === "=" && core?.equalsOnL) return { code: Codes.L, modifier: Codes.SHIFT };
  if (ch === "^" && core?.powerOnSqrt) return { code: Codes.SQRT, modifier: -1 };
  const name = ch === " " ? "SPACE" : ch.toUpperCase();
  if ((name.length === 1 && name in Codes) || name === "SPACE") return { code: Codes[name], modifier: -1 };
  if (ch in Shifted) return { code: Codes[Shifted[ch]], modifier: Codes.SHIFT };
  return null;
}

/**
 * キー入力の待ち行列：押す・離すを順に本体へ送り、ROM が読み取れる長さだけ保つ。
 * 押したままにしているキー（PC のキー、画面のキーを指で押している間）は離されるまで押したまま。
 */
export class KeyInput {
  /**
   * 空の待ち行列を作る。
   * @param {() => (import("./core.js").Core | null)} getCore いまの本体を返す関数（本体がなければ null。
   *   そのあいだキーは受け付けない）。
   * @param {(name: string, down: boolean) => void} [show] 本体のキーを押した・離したときに呼ぶ関数
   *   （name は Names のキーの名前。画面で押したキーを描くのに使う）。
   */
  constructor(getCore, show = () => {}) {
    this.getCore = getCore;
    this.show = show;
    /** @type {({code: number, down: boolean, cycles: number} | {check: () => number})[]} check は when() の分 */
    this.queue = [];
    this.held = new Set(); // 画面で押した SHIFT（次のキーまで押したまま）
    // 画面の SHIFT を押している指は、ゲームの操作なら（押したときにほかのキーを押したまま、押している間に
    // ほかのキーを送った、長く押した）離すと上がる。短く押しただけなら、文字を打つために次のキーまで押したまま。
    this.pressing = -1; // 指やボタンで今押している画面の SHIFT（なければ -1）
    this.pressingWithKey = false; // pressing を押したときにほかのキーを押したままだったか、押している間にほかのキーを送ったか
    this.holding = new Map(); // 元 → {code, modifier}
    this.wait = 0;
    this.overrun = 0;
  }
  /**
   * 待ち行列が空で、前の操作の待ち時間も過ぎたか（キー入力が終わったか）。
   * @returns {boolean}
   */
  get idle() {
    return this.queue.length === 0 && this.wait === 0;
  }
  /**
   * モードが変わるキー（BASIC・TEXT）か。このキーのあとは ModeSettleCycles だけ長く待つ。
   * @param {number} code キーコード。
   * @returns {boolean}
   */
  static changesMode(code) {
    return code === Codes.BASIC || code === Codes.TEXT;
  }
  /**
   * 操作を1つ待ち行列の後ろに足す（まだ送らない。送るのは next() と run()）。
   * @param {number} code キーコード。
   * @param {boolean} down true で押す、false で離す。
   * @param {number} cycles この操作を送ってから、次の操作を送るまでに待つサイクル数。
   */
  enqueue(code, down, cycles) {
    this.queue.push({ code, down, cycles });
  }
  /**
   * キーを1回押して離す。モードが変わるキーと ENTER は、そのあと長く待つ。画面で押したままにした SHIFT は
   * そのあとで離す。本体がなければ何もしない。
   * @param {number} code キーコード。
   */
  tap(code) {
    if (!this.getCore()) return;
    this.enqueue(code, true, KeyDownCycles);
    this.enqueue(code, false, KeyUpCycles);
    if (KeyInput.changesMode(code)) this.enqueue(code, false, ModeSettleCycles);
    if (code === Codes.ENTER) this.enqueue(code, false, EnterSettleCycles);
    this.releaseHeld();
    this.next();
  }
  /**
   * 画面で押したままにした SHIFT を離す（ほかのキーを押し終えたあと）。指で押している最中のものは残す。
   * 離す操作を待ち行列に足し、show で離したことを知らせる。
   */
  releaseHeld() {
    for (const modifier of [...this.held]) {
      if (modifier === this.pressing) {
        this.pressingWithKey = true;
        continue;
      }
      this.enqueue(modifier, false, ModifierCycles);
      this.held.delete(modifier);
      this.show(NameOf(modifier), false);
    }
  }
  /**
   * modifier を押したまま code を1回押して離し、そのあと modifier を離す。
   * @param {number} modifier 一緒に押すキー（SHIFT）のキーコード。
   * @param {number} code キーコード。
   */
  tapWith(modifier, code) {
    this.enqueue(modifier, true, ShiftLeadCycles);
    this.tap(code);
    this.enqueue(modifier, false, ShiftTailCycles);
  }
  /**
   * 画面の SHIFT：次のキーまで押したままにする（もう一度押すと離す。指を離したときは modifierUp）。
   * @param {string} name "SHIFT"。
   */
  toggleModifier(name) {
    const code = Codes[name];
    const down = !this.held.has(code);
    if (down) this.held.add(code);
    else this.held.delete(code);
    this.pressing = down ? code : -1;
    this.pressingWithKey = this.holding.size > 0;
    this.enqueue(code, down, down ? ShiftLeadCycles : ModifierCycles);
    this.next();
    this.show(name, down);
  }
  /**
   * 画面の SHIFT から指を離したとき：ゲームの操作として押していたなら離す。
   * 短く押しただけなら、次のキーまで押したままにする（toggleModifier）。
   * @param {string} name "SHIFT"。
   * @param {boolean} longPress 長く押していたか。
   */
  modifierUp(name, longPress) {
    const code = Codes[name];
    if (this.pressing !== code) return;
    this.pressing = -1;
    if (!this.held.has(code) || !(this.pressingWithKey || longPress)) return;
    this.held.delete(code);
    this.enqueue(code, false, ModifierCycles);
    this.next();
    this.show(name, false);
  }
  /**
   * 前のキーの時間が過ぎていれば、待ち行列の次の操作を本体へ送る。
   * @returns {boolean} 送ったら true。本体がない、まだ待っている、待ち行列が空なら false。
   */
  next() {
    const core = this.getCore();
    while (core && this.wait === 0 && this.queue.length) {
      const op = this.queue[0];
      if (op.check) {
        const again = op.check();
        if (again) {
          this.wait = again;
          return true;
        }
        this.queue.shift();
        continue;
      }
      this.queue.shift();
      core.key(op.code, op.down);
      this.wait = op.cycles;
      this.show(NameOf(op.code), op.down);
      return true;
    }
    return false;
  }
  /**
   * 待ち行列のここまでを送り終えたら、test が true になるまで本体を動かして待つ（PollCycles ごとに調べる）。
   * @param {(core: import("./core.js").Core) => unknown} test 調べる関数。
   * @param {number} seconds 待つ長さの上限（本体の秒）。
   * @returns {Promise<boolean>} true になったら true。seconds 秒たっても false のとき、本体が替わったとき、本体が
   *   ないときは false。待ち行列が clear() で捨てられたとき（リセットなど）も false。
   */
  when(test, seconds) {
    const core = this.getCore();
    if (!core) return Promise.resolve(false);
    return new Promise(resolve => {
      let left = Math.ceil((seconds * core.clockHz) / PollCycles);
      this.queue.push({
        cancel: () => resolve(false),
        check: () => {
          const ok = this.getCore() === core && !!test(core);
          if (ok || this.getCore() !== core || --left < 0) return resolve(ok), 0;
          return PollCycles;
        },
      });
      this.next();
    });
  }
  /**
   * by が離されるまで本体のキーを押したままにする。
   * 本体がないとき、同じ by で押したままのキーがあるときは何もしない。
   * @param {string} by 押している元を見分ける名前（PC のキーの KeyboardEvent.code、ポインターなら "p"＋pointerId）。
   * @param {number} code キーコード。
   * @param {number} [modifier=-1] 一緒に押したままにするキー（SHIFT）のキーコード。なければ -1。
   */
  hold(by, code, modifier = -1) {
    if (!this.getCore() || this.holding.has(by)) return;
    // 前のキーを離す前に次のキーを押しても、前のキーの SHIFT が次の文字にかからないようにする。
    for (const key of this.holding.values())
      if (key.modifier >= 0 && key.modifier !== modifier) {
        this.enqueue(key.modifier, false, ShiftTailCycles);
        key.modifier = -1;
      }
    if (modifier >= 0) this.enqueue(modifier, true, ShiftLeadCycles);
    this.enqueue(code, true, KeyDownCycles);
    this.holding.set(by, { code, modifier });
    this.next();
  }
  /**
   * hold() で押したままにしたキーを離す（一緒に押したキーも離す）。by で押していなければ何もしない。
   * @param {string} by hold() に渡した名前。
   */
  unhold(by) {
    const key = this.holding.get(by);
    if (!key) return;
    this.holding.delete(by);
    this.enqueue(key.code, false, KeyUpCycles);
    if (KeyInput.changesMode(key.code)) this.enqueue(key.code, false, ModeSettleCycles);
    if (key.modifier >= 0) this.enqueue(key.modifier, false, ShiftTailCycles);
    this.releaseHeld();
    this.next();
  }
  /** hold() で押したままのキーをすべて離す（ウィンドウから離れたときなど）。 */
  unholdAll() {
    for (const by of [...this.holding.keys()]) this.unhold(by);
  }
  /**
   * 待ち行列と押したままのキーをすべて捨て、本体のキーをすぐにすべて離す（リセットや初期化の前）。
   */
  clear() {
    for (const name of Object.keys(Codes)) this.show(name, false);
    this.holding.clear();
    this.getCore()?.release();
    this.held.clear();
    this.pressing = -1;
    for (const op of this.queue) op.cancel?.(); // 待っている読み込みなどを終わらせる（終わらないと次を受けない）
    this.queue = [];
    this.wait = 0;
    this.overrun = 0;
  }
  /**
   * 待ち行列を進めながら cycles サイクル実行する（前の実行で行き過ぎた分を引く）。
   * 命令は途中で止まらないので、行き過ぎた分を次から引き、本体が実時間より先に進まないようにする。
   * 本体がなければ何もしない。
   * @param {number} cycles 実行するサイクル数。
   */
  run(cycles) {
    const core = this.getCore();
    if (!core) return;
    let left = cycles - this.overrun;
    while (left > 0) {
      this.next();
      const batch = this.wait > 0 ? Math.min(left, this.wait) : left;
      const before = core.cycles;
      core.run(batch);
      const ran = core.cycles - before;
      left -= ran;
      if (this.wait > 0) this.wait = Math.max(0, this.wait - ran);
    }
    this.overrun = -left;
  }
  /**
   * 1文字を打つ（SHIFT が要る文字は SHIFT と一緒に押す）。
   * @param {string} ch 1文字。
   * @returns {boolean} 打てたら true。本体のキーで打てない文字なら false（何もしない）。
   */
  character(ch) {
    const key = characterKey(ch, this.getCore());
    if (!key) return false;
    if (key.modifier >= 0) this.tapWith(key.modifier, key.code);
    else this.tap(key.code);
    return true;
  }
  /**
   * 文字列をキー入力として送る（改行は ENTER、タブは空白4つ、対応しない文字は省く）。
   * @param {string} text 送る文字列（改行は CR LF・CR・LF のどれでもよい）。
   * @returns {{queued: number, skipped: number}} queued：待ち行列に入れた文字の数（タブは 4、改行は 1 と数える）。
   *   skipped：打てずに省いた文字の数。
   */
  paste(text) {
    let queued = 0,
      skipped = 0;
    for (const ch of text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ")) {
      if (ch === "\n") {
        this.tap(Codes.ENTER);
        queued++;
      } else if (this.character(ch)) queued++;
      else skipped++;
    }
    return { queued, skipped };
  }
}
