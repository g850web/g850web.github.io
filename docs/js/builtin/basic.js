// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC：プロンプト、文を順に実行するところ、エラーと中断。文ごとの働きは statements.js。
//
// 実行の位置（pos）は RAM の番地で、中間コードを毎回 RAM から読む（機械語がプログラムを書き換えることがある）。
// 直接実行の行だけは RAM に置かず、expr.source に持つ。画面の形は、純正の ROM で見たもの：RUN モードの式は答えを
// 右に寄せて出し、次のプロンプトに「>」を出さない。エラーは「ERROR 番号 IN 行」で、CLS キーで消すまで待つ。
import { Editor } from "./editor.js";
import { BasicError, Fault, Finish, syntax } from "./errors.js";
import { Expressions } from "./expr.js";
import { ListView } from "./listview.js";
import { Monitor } from "./monitor.js";
import { Angle } from "./math.js";
import { Mode, R, ms } from "./cpu.js";
import { answerText, fromBytes, text as numberText, toBytes, toInt } from "./num.js";
import { Area, Program } from "./program.js";
import { Columns, Symbol } from "./screen.js";
import { ProOnly, ProgramOnly, RunOnly, StatementTime, Statements } from "./statements.js";
import { Mark, elements, listing, tokenize } from "./tokenizer.js";
import { Type, Variables, VariablesTop } from "./vars.js";

const Colon = 0x3a,
  Star = 0x2a;
/** FOR、GOSUB などを重ねられる数。 */
const MostNesting = 40;
/** WAIT の 1 の長さ（1/64 秒。説明書）。 */
const WaitUnit = ms(1000 / 64);
/** 文の時間の初めの値（ミリ秒）。 */
const UsualStatementTime = 0.5;

/** BASIC。 */
/** プログラムの行を入れる時間。 */
const StoreTime = ms(100);

export class Basic {
  /** @param {import("./machine.js").BuiltinCore} m 本体。 */
  constructor(m) {
    this.m = m;
    this.program = new Program(m);
    this.vars = new Variables(m);
    this.expr = new Expressions(this);
    this.editor = new Editor(this);
    this.view = new ListView(this);
    this.monitor = new Monitor(this);
    this.mode = Mode.Run;
    this.angle = Angle.Deg;
    /** ANS キーで出す、最後の答え（なければ null）。 */
    this.answer = null;
    this.start();
    this.resetRun();
  }
  /** 実行の状態を、プロンプトに戻す。 */
  start() {
    /** 読んでいる位置、実行中の行の番地（0 は直接実行）、今の文の初め。 */
    this.pos = this.line = this.stmt = 0;
    this.running = false;
    /** 次のプロンプトに「>」を出すか。 */
    this.mark = true;
    /** エラーを出して、CLS キーを待っているか。 */
    this.error = false;
    /** 直前の文が、ほかの所へ飛んだか。 */
    this.jumped = false;
    this.cost = 0;
    this.expr.source = null;
    this.expr.nesting = 0;
    /** 答えを出したところか（次に打つ演算の記号は、答えに続く）。 */
    this.chain = false;
    /** 最後に打った行（エラーのあと ← → で呼び戻す）。 */
    this.typed = "";
  }
  /** RUN、NEW で戻すもの。 */
  resetRun() {
    /** FOR、GOSUB などの枠。 */
    this.stack = [];
    /** CONT で続ける所（{pos, line}）。 */
    this.cont = null;
    /** READ の続き（{line, pos, scan}）。 */
    this.data = null;
    this.wait = 0;
    this.waitKey = false;
    /** USING の書式（なければ null）。 */
    this.using = null;
    /** グラフィックの位置。 */
    this.dot = { x: 0, y: 0 };
  }
  /** RUN の前の準備（A〜Z のほかの変数を消す）。 */
  prepareRun() {
    this.vars.reset();
    this.resetRun();
  }
  /**
   * 保存する状態。動いているプログラムは、今の文から CONT で続けられるようにして残す
   * （働きの途中は保存できない。INPUT で待っていれば、CONT でもう一度聞く）。
   */
  state() {
    const bytes = v => [...toBytes(v)];
    return {
      mode: this.mode,
      angle: this.angle,
      answer: this.answer && bytes(this.answer),
      seed: this.expr.seed,
      vars: this.vars.state(),
      run: {
        cont: this.running && this.line ? { pos: this.stmt, line: this.line } : this.cont,
        stack: this.stack.map(f => (f.kind === "for" ? { ...f, limit: bytes(f.limit), step: bytes(f.step) } : f)),
        data: this.data,
        using: this.using,
        wait: this.wait,
        waitKey: this.waitKey,
        dot: this.dot,
      },
    };
  }
  /** 保存した状態に戻す。 */
  restore({ mode, angle, answer, seed, vars, run }) {
    this.start();
    this.resetRun();
    this.view.leave(); // 直していた一覧は、戻した状態のものではない
    this.view.current = null;
    Object.assign(this, { mode, angle });
    this.answer = answer && fromBytes(answer);
    this.expr.seed = seed;
    this.vars.restore(vars);
    if (!run) return; // 前の版で保存したもの
    const { stack, ...rest } = run;
    Object.assign(this, rest);
    this.stack = stack.map(f => (f.kind === "for" ? { ...f, limit: fromBytes(f.limit), step: fromBytes(f.step) } : f));
  }

  // ---- 起動 ------------------------------------------------------------------------------------
  /** リセットのあと（system.boot() から）。 @param {boolean} warm RAM の中身が使えたか。 */
  boot(warm) {
    const { screen } = this.m;
    // モニタで電源を入れ直すと、RUN モードに戻ったことを出す（純正と同じ）
    if (this.mode === Mode.Mon) {
      screen.print("RUN MODE");
      screen.newline();
    }
    this.start();
    this.resetRun();
    this.answer = null;
    this.mode = Mode.Run;
    this.angle = Angle.Deg;
    if (warm) this.m.w16(Area.Variables, VariablesTop - this.vars.used); // 電源を切っても変数は残る
  }
  /** RAM を作り直したとき。 */
  cold() {
    this.vars.clear();
  }
  /**
   * BASIC の働き：プロンプトから始める（モニタにいれば、モニタの「*」から）。
   * @param {string[]} [typed] モニタで、先に打ったことにする行（機械語の読み込みから）。
   */
  *main(typed = []) {
    this.start();
    this.showSymbols();
    yield* this.prompts(typed);
  }
  /** モードと角度の表示シンボルを出す。 */
  showSymbols() {
    const { screen } = this.m;
    screen.symbol(Symbol.Run, this.mode === Mode.Run);
    screen.symbol(Symbol.Pro, this.mode === Mode.Pro);
    screen.symbol(Symbol.De, this.angle === Angle.Deg);
    screen.symbol(Symbol.G, this.angle !== Angle.Rad);
    screen.symbol(Symbol.Rad, this.angle !== Angle.Deg);
    this.busy(false);
  }
  /** 入力を待って実行することを繰り返す。 @param {string[]} [typed] */
  *prompts(typed = []) {
    for (;;) {
      if (this.mode === Mode.Mon) {
        yield* this.monitor.run(typed);
        typed = [];
        continue;
      }
      this.running = false;
      this.expr.source = null;
      this.busy(false);
      const got = this.error ? yield* this.errorWait() : yield* this.readPrompt();
      if (!got) continue;
      if ("text" in got) {
        if (got.text.trim()) yield* this.enter(got.text, got.edit);
      } else yield* this.command(got);
    }
  }
  /** プロンプトで 1 行読む。 */
  *readPrompt() {
    const { editor, view, m } = this;
    if (view.cursor && this.mode === Mode.Pro) return yield* view.resume();
    if (view.shown && this.mode === Mode.Pro) {
      editor.pos = Columns * 6;
      const key = yield* m.keys.get({ brk: true, off: true });
      if ("key" in key && ["UP", "DOWN", "OFF"].includes(key.key)) return key;
      if ("key" in key && key.key === "BREAK") return null;
      if ("key" in key && (key.key === "LEFT" || key.key === "RIGHT") && view.at !== null) {
        editor.insert = false;
        return yield* view.edit(key.key);
      }
      view.shown = false;
      m.keys.unget(key);
      this.mark = false;
    }
    if (this.mark) editor.mark(">");
    else editor.noMark();
    this.mark = true;
    return yield* editor.read();
  }
  /** エラーのあと：CLS キーで消すまで、ほかのキーは受け付けない（← → は打った行を呼び戻す）。 */
  *errorWait() {
    const { m, editor } = this;
    for (;;) {
      const key = yield* m.keys.get({ off: true });
      if (!("key" in key)) continue;
      if (key.key === "CLS") {
        this.error = false;
        m.screen.clear();
        this.mark = true;
        return null;
      }
      if (key.key === "OFF") {
        yield* m.keys.powerOff();
        return null;
      }
      if ((key.key === "LEFT" || key.key === "RIGHT") && this.typed) {
        // 純正は、エラーの下の段に打った行を出す
        this.error = false;
        editor.open();
        editor.putText(this.typed);
        return yield* editor.read();
      }
    }
  }
  /** 行でない入力（CLS、BASIC キー、↑ ↓ など）。 */
  *command({ key }) {
    const { m, view } = this;
    if (key === "CLS") {
      m.screen.clear();
      this.mark = true;
      view.current = null;
    } else if (key === "BASIC") {
      this.mode = this.mode === Mode.Run ? Mode.Pro : Mode.Run;
      this.showSymbols();
      m.screen.clear();
      m.screen.print(this.mode === Mode.Run ? "RUN MODE" : "PROGRAM MODE");
      m.screen.newline();
      this.mark = true;
      view.current = null;
    } else if (key === "OFF") yield* m.keys.powerOff();
    else if ((key === "UP" || key === "DOWN") && this.mode === Mode.Pro) {
      if (key === "UP") view.up();
      else view.down();
      this.mark = false;
    }
  }
  /** 打った行を、プログラムに入れるか、直接実行する。 */
  *enter(text, edit = false) {
    this.typed = text;
    let found;
    try {
      found = tokenize(text, this.mode === Mode.Pro);
    } catch (error) {
      if (!(error instanceof BasicError)) throw error;
      this.view.leave();
      this.report(error.number);
      return;
    }
    const { number, body } = found;
    if (number !== null) {
      try {
        this.program.store(number, body);
        this.forgetPlaces();
        // 直している行は、その場で直す形に出し直す（純正と同じ）
        if (body.length && edit) this.view.restored(this.program.line(number));
        else if (body.length) this.view.stored(this.editor.lastRow ?? 0, this.program.line(number));
        this.mark = false;
        yield StoreTime; // 純正は、行を入れるのに時間がかかる（カーソルの点滅の始まりで分かる）
      } catch (error) {
        if (!(error instanceof BasicError)) throw error;
        this.view.leave();
        this.report(error.number);
      }
      return;
    }
    if (edit) this.view.leave();
    else this.editor.redisplay(listing(body));
    this.expr.source = [...body, Mark.End];
    this.line = 0;
    this.pos = 0;
    yield ms(5);
    this.busy(true); // 直接実行の間も BUSY を点ける（純正と同じ）
    yield* this.execute();
  }
  /** プログラムが変わったので、行を指すもの（FOR・GOSUB の枠、CONT、READ）を消す。 */
  forgetPlaces() {
    this.stack = [];
    this.cont = this.data = null;
  }

  // ---- 実行 ------------------------------------------------------------------------------------
  /** 今の位置から、終わるまで実行する。 */
  *execute() {
    try {
      yield* this.statements();
      this.finishProgram();
    } catch (error) {
      if (error instanceof Finish) {
        this.mark = error.mark;
        yield Math.max(1, Math.round(this.cost));
        return;
      }
      if (!(error instanceof BasicError)) throw error;
      this.report(error.number, this.running ? this.line : 0);
    }
  }
  /** プログラムの終わりに来た。 */
  finishProgram() {
    if (!this.running) return;
    this.running = false;
    this.cont = null;
    this.mark = true;
  }
  /** 文を順に実行する。 */
  *statements() {
    const { expr, m } = this;
    for (;;) {
      if (m.keys.takeBreak() && this.running) this.interrupt();
      const code = expr.peek();
      if (code === Colon) {
        if (!this.running) syntax(); // 直接実行は 1 文だけ（純正と同じ）
        this.pos++;
        continue;
      }
      if (code === Mark.End) {
        if (!this.running) return;
        if (!this.enterLine(this.program.next(this.line))) return;
        continue;
      }
      this.stmt = this.pos;
      this.cost = 0;
      this.jumped = false;
      const work = this.statement();
      if (work) yield* work;
      if (!this.jumped) this.checkEnd();
      yield Math.max(1, Math.round(this.cost));
    }
  }
  /** 今の位置の文を始める。 @returns {Iterator | void} 待つことのある文はジェネレーター。 */
  statement() {
    const { expr } = this,
      code = expr.peek(),
      direct = !this.running;
    if (code === Mark.Keyword) {
      const token = expr.byte(this.pos + 1),
        work = Statements.get(token);
      if (!work) {
        if (direct) return this.showValue();
        syntax();
      }
      if (direct) this.checkDirect(token);
      this.pos += 2;
      this.cost += ms(StatementTime.get(token) ?? UsualStatementTime);
      return work(this);
    }
    if (code === Star && this.running) {
      this.pos++;
      while (/[A-Z0-9]/.test(String.fromCharCode(expr.byte(this.pos)))) this.pos++;
      this.jumped = true;
      return undefined;
    }
    if (code === 0x27 && this.running) {
      this.skipRest();
      return undefined;
    }
    if (code >= 0x41 && code <= 0x5a && this.isAssignment()) {
      if (direct && this.mode === Mode.Pro) throw new BasicError(Fault.Mode);
      return this.assign();
    }
    if (direct) return this.showValue();
    return syntax();
  }
  /** 直接実行できる文か。 */
  checkDirect(token) {
    if (ProgramOnly.has(token)) throw new BasicError(Fault.Mode);
    if (this.mode === Mode.Run ? ProOnly.has(token) : RunOnly.has(token)) throw new BasicError(Fault.Mode);
  }
  /** 今の位置が「変数 =」か（名前と添字のかっこを読み飛ばして見る）。 */
  isAssignment() {
    const { expr } = this;
    let at = this.pos;
    const isName = c => (c >= 0x41 && c <= 0x5a) || (c >= 0x30 && c <= 0x39);
    while (isName(expr.byte(at))) at++;
    if (expr.byte(at) === 0x24) at++;
    while (expr.byte(at) === 0x20) at++;
    if (expr.byte(at) === 0x28)
      for (let depth = 0; ; at++) {
        const c = expr.byte(at);
        if (c === Mark.End) return false;
        if (c === 0x28) depth++;
        else if (c === 0x29 && --depth === 0) {
          at++;
          break;
        }
      }
    while (expr.byte(at) === 0x20) at++;
    return expr.byte(at) === 0x3d;
  }
  /** 文の後ろが「:」か行の終わりであることを確かめる（ELSE の前には、いつも「:」が入っている）。 */
  checkEnd() {
    if (!this.atEnd()) syntax();
  }
  /** 文の終わりにいるか。 */
  atEnd() {
    const code = this.expr.peek();
    return code === Colon || code === Mark.End;
  }
  /** 行の終わりまで飛ばす。 */
  skipRest() {
    while (this.expr.byte(this.pos) !== Mark.End) this.pos++;
  }
  /** 文の終わりまで飛ばす（文字列の中の「:」は飛ばす）。 */
  skipStatement() {
    const { expr } = this;
    for (let quoted = false; ; this.pos++) {
      const code = expr.byte(this.pos);
      if (code === Mark.End || (!quoted && code === Colon)) return;
      if (code === 0x22) quoted = !quoted;
      else if (!quoted && code === Mark.Line) this.pos += 2;
      else if (!quoted && code === Mark.Keyword) this.pos++;
    }
  }
  /** 今の行の残りから、キーワードを探す。 @returns {number} その後ろの位置（なければ -1）。 */
  findInLine(token) {
    const { expr } = this;
    let end = this.pos;
    while (expr.byte(end) !== Mark.End) end++;
    const body = [];
    for (let at = this.pos; at < end; at++) body.push(expr.byte(at));
    for (const e of elements(body)) if (e.token === token) return this.pos + e.at + e.size;
    return -1;
  }
  /**
   * 後ろの文を、ふさわしいキーワードまで飛ばす（WHILE の WEND、SWITCH の CASE など）。open が重なれば数える。
   * @param {number} open 入れ子を作るキーワード。
   * @param {number[]} targets 探すキーワード。最後のものが open を閉じる。
   * @param {number} fault 見つからないときのエラー。
   * @returns {number} 見つけたキーワード。位置はその後ろ。
   */
  skipBlock(open, targets, fault) {
    const { program, m } = this,
      closer = targets.at(-1);
    let depth = 0,
      line = this.line,
      from = this.pos;
    if (!this.running) throw new BasicError(fault);
    while (!program.atEnd(line)) {
      const start = line + 3,
        body = m.read(start, program.next(line) - 1 - start);
      for (const { at, size, token } of elements(body, Math.max(0, from - start))) {
        if (token === open) depth++;
        else if (token === closer && depth) depth--;
        else if (!depth && targets.includes(token)) {
          this.line = line;
          this.pos = start + at + size;
          this.jumped = true;
          return token;
        }
      }
      line = program.next(line);
      from = line + 3;
    }
    throw new BasicError(fault);
  }
  /** 代入（LET）。 */
  assign() {
    const { expr, vars } = this,
      place = expr.variable(true);
    expr.expect(0x3d);
    const value = expr.logic();
    this.cost += ms(0.5);
    vars.set(place, value);
    if (this.running) return;
    // 直接実行：入れた値を、式の答えと同じ形で出す（数は右に寄せる。実機で Y=1/7 は 0.142857142）
    const stored = vars.get(place);
    if (place.type === Type.String) this.showText(value);
    else {
      this.answer = stored;
      this.showNumber(answerText(stored));
    }
  }
  /** 直接実行の、式だけの文：答えを出す（PRO モードでは何もしない）。 */
  showValue() {
    const { expr } = this;
    if (this.mode === Mode.Pro) {
      this.skipRest();
      throw new Finish();
    }
    const value = expr.logic();
    if (expr.peek() !== Mark.End) syntax();
    if (typeof value === "string") this.showText(value);
    this.answer = value;
    this.showNumber(answerText(value));
  }
  /** 答えを行の右に寄せて出し、次のプロンプトの「>」を出さない。 */
  showNumber(text) {
    const { screen } = this.m;
    this.chain = true;
    if (screen.x) screen.newline();
    screen.print(text.padStart(Columns));
    screen.newline();
    throw new Finish(false);
  }
  /** 文字列の答えを左から出す。 */
  showText(text) {
    const { screen } = this.m;
    if (screen.x) screen.newline();
    screen.print(text);
    screen.newline();
    throw new Finish(false);
  }
  /** ANS キーで打ったことにする文字。 */
  answerText() {
    return this.answer ? numberText(this.answer) : "";
  }
  /** INPUT で打った数の式を計算する。 @param {string} text */
  evaluateText(text) {
    const { expr } = this,
      { source } = expr,
      { pos } = this;
    expr.source = [...tokenize(text, false).body, Mark.End];
    this.pos = 0;
    try {
      const v = expr.number();
      if (expr.peek() !== Mark.End) syntax();
      return v;
    } finally {
      expr.source = source;
      this.pos = pos;
    }
  }

  // ---- 飛び先 ----------------------------------------------------------------------------------
  /**
   * 行の初めから実行する。
   * @param {number} at 行の番地。
   * @returns {boolean} プログラムの終わりなら false。
   */
  enterLine(at) {
    this.jumped = true;
    if (this.program.atEnd(at)) {
      this.finishProgram();
      return false;
    }
    this.line = at;
    this.pos = at + 3;
    return true;
  }
  /** プログラムの行へ飛ぶ（直接実行なら、プログラムを始める）。 */
  jump(at) {
    if (!this.running) {
      this.running = true;
      this.expr.source = null;
      this.busy(true);
    }
    if (!this.enterLine(at)) throw new Finish();
  }
  /**
   * 行の指定（行番号、*ラベル、式）を読む。
   * @returns {number} 行の番地。
   * @throws {BasicError} なければ ERROR 40。
   */
  target() {
    const { expr, program } = this,
      code = expr.peek();
    if (code === Mark.Line) {
      this.pos += 3;
      return program.line((expr.byte(this.pos - 2) << 8) | expr.byte(this.pos - 1));
    }
    if (code === Star) {
      this.pos++;
      let name = "";
      for (let c = expr.byte(this.pos); /[A-Z0-9]/.test(String.fromCharCode(c)); c = expr.byte(++this.pos))
        name += String.fromCharCode(c);
      return this.findLabel(name);
    }
    return program.line(toInt(expr.number(), 1, 65535, Fault.UndefinedLine));
  }
  /** 飛び先の指定を読み飛ばす（ON の、選ばれなかった飛び先）。 */
  skipTarget() {
    const { expr } = this,
      code = expr.peek();
    if (code === Mark.Line) this.pos += 3;
    else if (code === Star) {
      this.pos++;
      while (/[A-Z0-9]/.test(String.fromCharCode(expr.byte(this.pos)))) this.pos++;
    } else expr.logic();
  }
  /** 行の頭の *ラベル を探す。 */
  findLabel(name) {
    const { program, m } = this;
    for (const line of program.lines()) {
      let at = line + 3;
      while (m.r8(at) === 0x20) at++;
      if (m.r8(at++) !== Star) continue;
      if ([...name].some((c, i) => m.r8(at + i) !== c.charCodeAt(0))) continue;
      if (!/[A-Z0-9]/.test(String.fromCharCode(m.r8(at + name.length)))) return line;
    }
    throw new BasicError(Fault.UndefinedLine);
  }
  /** 枠を積む。 */
  pushFrame(frame) {
    if (this.stack.length >= MostNesting) throw new BasicError(Fault.Nesting);
    this.stack.push({ ...frame, line: this.line, pos: this.pos });
  }
  /** GOSUB。 */
  gosub(at) {
    this.pushFrame({ kind: "gosub" });
    this.jump(at);
  }

  // ---- 終わり、エラー、中断 --------------------------------------------------------------------
  /**
   * エラーを出して止まる（CLS キーを押すまで待つ）。
   * @param {number} number エラーの番号。 @param {number} [at] 「IN」で出す行の番地（0 は直接実行）。
   */
  report(number, at = 0) {
    const { screen } = this.m;
    if (at) this.cont = null;
    this.stack = at ? [] : this.stack;
    this.running = false;
    this.expr.source = null;
    if (screen.x) screen.newline();
    // 純正も、文の後ろの 1 文字を消す（絵の上に出すと分かる）
    screen.print(`ERROR ${number}` + (at ? ` IN ${this.program.number(at)}` : "") + " ");
    screen.newline();
    this.error = true;
  }
  /** ON/BRK か STOP で止める。 */
  interrupt() {
    const { m } = this;
    this.cont = { pos: this.pos, line: this.line };
    m.keys.flush();
    if (m.screen.x) m.screen.newline();
    m.screen.print(`BREAK IN ${this.program.number(this.line)} `);
    m.screen.newline();
    this.running = false;
    throw new Finish(false);
  }

  // ---- 表示と角度 ------------------------------------------------------------------------------
  /** 表示シンボル BUSY。 */
  busy(on) {
    this.m.screen.symbol(Symbol.Busy, on);
  }
  /** 角度の単位を決める。 @param {number} unit Angle の値。 */
  setAngle(unit) {
    this.angle = unit;
    this.showSymbols();
    if (this.running) this.busy(true);
  }

  // ---- 待つ ------------------------------------------------------------------------------------
  /** PRINT、GPRINT、PSET などの後の、WAIT の待ち。 */
  *afterOutput() {
    const { keys } = this.m;
    if (!this.running) return;
    if (this.waitKey) {
      yield Math.max(1, Math.round(this.cost));
      this.cost = 0;
      for (;;) {
        const key = yield* keys.get({ brk: true });
        if ("key" in key && key.key === "ENTER") return;
        if ("key" in key && key.key === "BREAK") {
          keys.broken = true;
          return;
        }
      }
    }
    for (let left = this.wait; left > 0 && !keys.broken; left--) yield WaitUnit;
  }

  // ---- 機械語 ----------------------------------------------------------------------------------
  /**
   * 機械語を呼ぶ（CALL）。戻ったら、文の続きから。
   * @param {number} address
   * @returns {Generator}
   */
  *call(address) {
    yield Math.max(1, Math.round(this.cost));
    this.cost = 0;
    yield { call: address };
    this.m.set(R.Bank, this.m.r8(0x7900) & 0x0f); // 機械語が替えた ROM の頁を、BASIC の頁に戻す
  }
}
