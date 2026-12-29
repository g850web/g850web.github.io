// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の文。キーワードの番号ごとに、Basic を受け取って働く関数を持つ。
//
// 待つことのある文（PRINT、INPUT、BEEP、CALL など）はジェネレーターを返す。文の位置は basic.pos で、キーワードの
// 後ろから始まり、文の終わりで止める。書き方は説明書の「命令の解説」、画面の形は純正の ROM で見たもの。
import { circle, gcursor, gprint, line, paint, pset } from "./drawing.js";
import { BasicError, Fault, Finish, syntax } from "./errors.js";
import { readNumber } from "./expr.js";
import { Angle } from "./math.js";
import { Mode, ms } from "./cpu.js";
import { add, compare, fromInt, round, text as numberText } from "./num.js";
import { formatNumber, parseFormat } from "./using.js";
import { Columns, Dot, Rows } from "./screen.js";
import { LastLine, Mark, T, elements } from "./tokenizer.js";
import { Type } from "./vars.js";

const Comma = 0x2c,
  Semicolon = 0x3b,
  Minus = 0x2d,
  Star = 0x2a;
/** 「,」で区切る欄の桁数。 */
const ZoneWidth = 12;
/** 音：tone の周波数（1300000 / (166 + 22 × tone) Hz。説明書の 0 で約 7 kHz、255 で約 230 Hz に合う）と、省いたときの値。 */
const ToneBase = 166,
  ToneStep = 22,
  ToneClock = 1300000,
  UsualTone = 7,
  UsualLength = 160;

/** 文の初めに数える時間（ミリ秒）。式の時間は、式が別に数える。 */
const Times = {
  ...{ PRINT: 1.15, INPUT: 5, FOR: 2, NEXT: 1.5, GOTO: 0.5, GOSUB: 0.8, RETURN: 0.5, IF: 1, ON: 1, REM: 0.05 },
  ...{ DATA: 0.2, READ: 2, RESTORE: 2, DIM: 4, ERASE: 3, CLEAR: 4, LET: 0.3, END: 2, STOP: 2, CLS: 24 },
  ...{ LOCATE: 1, PSET: 1.5, PRESET: 1.5, LINE: 0, CIRCLE: 3, PAINT: 3, GCURSOR: 1, GPRINT: 1, POKE: 1, CALL: 1 },
};
export const StatementTime = new Map(Object.entries(Times).map(([name, time]) => [T[name], time]));

/** 0〜65535 の値。 */
const word = b => b.expr.integer(0, 65535);

// ---- PRINT -------------------------------------------------------------------------------------
// PRINT の時間（ミリ秒）。純正 ROM で、同じ文をくり返した時間から合わせた。
const CharTime = 0.2,
  NumberTime = 1.7,
  ScrollTime = 12.6;
/** 文字を出す。 @param {number} charged 時間を数える文字の数（数を右に寄せる空白は数えない）。 */
function put(b, text, charged = text.length) {
  b.m.screen.print(text);
  b.cost += ms(charged * CharTime);
}
/** PRINT [USING "書式";] 項目[;|,項目]…。 */
function* print(b) {
  const { screen } = b.m,
    scrolls = screen.scrolls;
  yield* items(b, true);
  b.cost += ms((screen.scrolls - scrolls) * ScrollTime);
  yield* b.afterOutput();
}
/** LPRINT：プリンターはないので、式を計算するだけ。 */
function* lprint(b) {
  yield* items(b, false);
}
/**
 * PRINT の項目を出す。数だけ 1 つなら右に寄せる。「;」の後ろは詰めて、「,」は 12 桁の欄（数は欄の右に寄せる）。
 * @param {boolean} show 画面に出すか。
 */
function* items(b, show) {
  const { expr, m } = b,
    { screen } = m;
  const out = (text, charged) => show && put(b, text, charged);
  let first = true,
    afterComma = false,
    separated = false,
    format = b.using;
  if (b.atEnd()) {
    if (show) screen.newline();
    return;
  }
  while (!b.atEnd()) {
    if (expr.word(T.USING)) {
      format = b.atEnd() || expr.peek() === Semicolon ? null : parseFormat(expr.string());
      if (!expr.accept(Semicolon) && !b.atEnd()) syntax();
      continue;
    }
    separated = false;
    const v = expr.logic(),
      after = expr.peek(),
      more = after === Comma || after === Semicolon,
      inZone = afterComma || after === Comma;
    if (typeof v === "string") out(format?.text ? v.slice(0, format.text).padEnd(format.text) : v);
    else {
      let text = format?.number ? formatNumber(v, format.number) : numberText(v);
      const charged = text.length;
      b.cost += ms(NumberTime);
      if (first && !more) text = text.padStart(Columns - screen.x);
      else if (inZone) text = text.padStart(ZoneWidth - (screen.x % ZoneWidth));
      out(text, first && !more ? charged : text.length);
    }
    first = false;
    if (after === Semicolon) {
      b.pos++;
      separated = true;
    } else if (after === Comma) {
      b.pos++;
      separated = afterComma = true;
      if (show) {
        if (screen.x >= Columns) screen.wrap();
        else out(" ".repeat((ZoneWidth - (screen.x % ZoneWidth)) % ZoneWidth));
        if (screen.x >= Columns) screen.newline();
      }
    } else if (!b.atEnd()) syntax();
  }
  if (!separated && show) screen.newline();
}
/** USING ["書式"]：PRINT の数の形を決める。 */
function using(b) {
  b.using = b.atEnd() ? null : parseFormat(b.expr.string());
}

// ---- INPUT -------------------------------------------------------------------------------------
/** INPUT ["文字列";|,]変数[,["文字列";|,]変数]…。 */
function* input(b) {
  const { expr, editor, m } = b;
  do {
    let prompt = null,
      keep = true;
    if (expr.peek() === 0x22) {
      prompt = expr.string();
      keep = expr.accept(Semicolon);
      if (!keep) expr.expect(Comma);
    }
    const place = expr.variable(true);
    yield Math.max(1, Math.round(b.cost));
    b.cost = 0;
    b.busy(false); // 入力を待つ間は BUSY を消す（純正と同じ）
    const got = yield* editor.input(prompt ?? "?", keep && prompt !== null);
    b.busy(true);
    if (got === null) {
      b.pos = b.stmt;
      b.interrupt();
    }
    if (got.trim() === "") {
      b.skipStatement(); // 何も打たずに ENTER：残りの変数は聞かずに、文を終える（純正と同じ）
      return;
    }
    if (place.type === Type.String) b.vars.set(place, got);
    else b.vars.set(place, b.evaluateText(got));
  } while (expr.accept(Comma));
}

// ---- READ、DATA --------------------------------------------------------------------------------
/** READ 変数[,…]。 */
function read(b) {
  const { expr, vars } = b;
  do {
    const place = expr.variable(true);
    vars.set(place, dataItem(b, place.type === Type.String));
  } while (expr.accept(Comma));
}
/** 次の DATA の値。 */
function dataItem(b, isText) {
  const { program, m } = b;
  b.data ??= { line: program.first, pos: program.first + 3, scan: true };
  const { data } = b;
  if (data.scan) findData(b);
  const end = program.next(data.line) - 1;
  let text = String.fromCharCode(...m.read(data.pos, end - data.pos)),
    used,
    item;
  const blank = /^ */.exec(text)[0].length;
  data.pos += blank;
  text = text.slice(blank);
  if (text[0] === '"') {
    const close = text.indexOf('"', 1);
    item = text.slice(1, close < 0 ? text.length : close);
    used = close < 0 ? text.length : close + 1;
  } else {
    [item] = /^[^,:]*/.exec(text);
    used = item.length;
    item = item.trimEnd();
  }
  if (!isText) {
    if (text[0] === '"') throw new BasicError(Fault.Type);
    item = readNumber(item).num;
  }
  used += /^ */.exec(text.slice(used))[0].length;
  const after = text[used];
  data.pos += used + (after === "," ? 1 : 0);
  data.scan = after !== ",";
  return item;
}
/** data の位置から後ろの DATA を探す。 */
function findData(b) {
  const { program, m, data } = b;
  let { line, pos } = data;
  while (!program.atEnd(line)) {
    const start = line + 3,
      body = m.read(start, program.next(line) - 1 - start);
    for (const { at, size, token } of elements(body, Math.max(0, pos - start)))
      if (token === T.DATA) {
        Object.assign(data, { line, pos: start + at + size, scan: false });
        return;
      }
    line = program.next(line);
    pos = line + 3;
  }
  throw new BasicError(Fault.OutOfData);
}
function restore(b) {
  if (b.atEnd()) {
    b.data = null;
    return;
  }
  const at = b.target();
  b.data = { line: at, pos: at + 3, scan: true };
}

// ---- 飛ぶ、繰り返す ----------------------------------------------------------------------------
function goto_(b) {
  b.jump(b.target());
}
function gosub(b) {
  b.gosub(b.target());
}
function return_(b) {
  while (b.stack.length && b.stack.at(-1).kind !== "gosub") b.stack.pop();
  const frame = b.stack.pop();
  if (!frame) throw new BasicError(Fault.NoGosub);
  Object.assign(b, { pos: frame.pos, line: frame.line });
}
function for_(b) {
  const { expr, vars, stack } = b,
    place = expr.variable(true);
  if (place.index >= 0 || place.type !== Type.Number) syntax();
  expr.expect(0x3d);
  vars.set(place, expr.number());
  if (!expr.word(T.TO)) syntax();
  const limit = round(expr.number()),
    step = expr.word(T.STEP) ? expr.number() : fromInt(1);
  // 同じ変数の FOR があれば、そこから上を捨てる
  for (let i = stack.length - 1; i >= 0 && stack[i].kind === "for"; i--)
    if (stack[i].key === place.key) {
      stack.length = i;
      break;
    }
  b.pushFrame({ kind: "for", key: place.key, limit, step });
}
function next(b) {
  const { expr, vars, stack } = b,
    code = expr.peek(),
    place = code >= 0x41 && code <= 0x5a ? expr.variable(true) : null;
  let frame = stack.at(-1);
  while (frame?.kind === "for" && place && frame.key !== place.key) {
    stack.pop();
    frame = stack.at(-1);
  }
  if (frame?.kind !== "for") throw new BasicError(Fault.NoFor);
  const at = { key: frame.key, type: Type.Number, index: -1 };
  vars.set(at, add(vars.get(at), frame.step));
  const order = compare(vars.get(at), frame.limit);
  if (frame.step.neg ? order < 0 : order > 0) {
    stack.pop();
    return;
  }
  Object.assign(b, { pos: frame.pos, line: frame.line });
  b.jumped = true;
}
/** IF 条件 [THEN] 文|行番号 [ELSE 文|行番号]。 */
function if_(b) {
  const { expr } = b;
  const truth = !expr.number().zero;
  // 行の終わりの THEN は、ELSE・ENDIF の行までの IF（説明書の IF...THEN...ELSE...ENDIF）
  if (b.running && expr.word(T.THEN) && expr.peek() === Mark.End) {
    if (!truth) skipIfBlock(b, true);
    return;
  }
  if (truth) {
    if (expr.peek() === Mark.Line) goto_(b);
    b.jumped = true; // 続く文を、そのまま実行する
    return;
  }
  // ELSE を探す（なければ行の終わりへ）
  const else_ = b.findInLine(T.ELSE);
  if (else_ < 0) {
    b.skipRest();
    return;
  }
  b.pos = else_;
  if (expr.peek() === Mark.Line) goto_(b);
  b.jumped = true;
}
/** ON 式 GOTO|GOSUB 行[,行]…。 */
function on(b) {
  const { expr } = b,
    choice = expr.integer(-32768, 65535),
    isGosub = !expr.word(T.GOTO);
  if (isGosub && !expr.word(T.GOSUB)) syntax();
  if (choice < 1) {
    b.skipStatement();
    return;
  }
  for (let i = 1; i < choice; i++) {
    b.skipTarget();
    if (!expr.accept(Comma)) {
      b.skipStatement();
      return;
    }
  }
  const at = b.target();
  if (!isGosub) {
    b.jump(at);
    return;
  }
  while (expr.accept(Comma)) b.skipTarget();
  b.gosub(at);
}
function repeat(b) {
  b.pushFrame({ kind: "repeat" });
}
function until(b) {
  const done = !b.expr.number().zero,
    frame = b.stack.at(-1);
  if (frame?.kind !== "repeat") throw new BasicError(Fault.NoRepeat);
  if (done) b.stack.pop();
  else {
    Object.assign(b, { pos: frame.pos, line: frame.line });
    b.jumped = true;
  }
}
function while_(b) {
  const start = { pos: b.stmt, line: b.line };
  if (!b.expr.number().zero) {
    b.pushFrame({ kind: "while", start });
    return;
  }
  b.skipBlock(T.WHILE, [T.WEND], Fault.NoWend);
}
function wend(b) {
  const frame = b.stack.at(-1);
  if (frame?.kind !== "while") throw new BasicError(Fault.NoWhile);
  b.stack.pop();
  Object.assign(b, frame.start);
  b.jumped = true;
}
/** SWITCH 変数：同じ値の CASE か DEFAULT へ（説明書：SWITCH の後ろは変数だけ）。 */
function switch_(b) {
  const value = b.vars.get(b.expr.variable(false));
  b.pushFrame({ kind: "switch" });
  for (;;) {
    const token = b.skipBlock(T.SWITCH, [T.CASE, T.DEFAULT, T.ENDSWITCH], Fault.NoEndswitch);
    if (token === T.ENDSWITCH) {
      b.stack.pop();
      return;
    }
    if (token === T.DEFAULT) return;
    do {
      const v = b.expr.logic();
      if (typeof v !== typeof value) throw new BasicError(Fault.Type);
      if (typeof v === "string" ? v === value : compare(v, value) === 0) {
        b.skipStatement(); // 残りの値（文字列の中の「:」も）を飛ばす
        return;
      }
    } while (b.expr.accept(Comma));
  }
}
/** 実行していて CASE・DEFAULT に来た：ENDSWITCH の後ろへ。 */
function caseEnd(b) {
  if (b.stack.at(-1)?.kind !== "switch") throw new BasicError(Fault.NoSwitch);
  b.skipBlock(T.SWITCH, [T.ENDSWITCH], Fault.NoEndswitch);
  b.stack.pop();
}
function endswitch(b) {
  if (b.stack.at(-1)?.kind !== "switch") throw new BasicError(Fault.NoSwitch);
  b.stack.pop();
}
/** ELSE、REM、'：行の終わりへ。 */
const rest = b => b.skipRest();
/** ELSE：行の初めなら IF の区切りなので、対の ENDIF の後ろへ。ほかは 1 行の IF の続きなので、行の残りを飛ばす。 */
function else_(b) {
  const start = b.line + 3;
  if (b.running && b.pos <= start + 3) skipIfBlock(b, false);
  else b.skipRest();
}
/**
 * 行の初めの IF（THEN で終わるもの）・ELSE・ENDIF を数えて、対の ELSE か ENDIF の後ろへ進む。
 * @param {boolean} toElse ELSE でも止まるか（IF が偽のとき）。
 * @throws {BasicError} ENDIF がなければ ERROR 61。
 */
function skipIfBlock(b, toElse) {
  const { program, m } = b;
  let depth = 0;
  for (let line = program.next(b.line); !program.atEnd(line); line = program.next(line)) {
    const start = line + 3,
      list = [...elements(m.read(start, program.next(line) - 1 - start))],
      first = list.find(e => e.code !== 0x3a && e.code !== 0x20);
    if (!first) continue;
    const go = () => {
      b.line = line;
      b.pos = start + first.at + first.size;
      b.jumped = true;
    };
    if (first.token === T.IF && list.at(-1)?.token === T.THEN) depth++;
    else if (first.token === T.ENDIF) {
      if (!depth) return go();
      depth--;
    } else if (first.token === T.ELSE && !depth && toElse) return go();
  }
  throw new BasicError(Fault.NoEndif);
}

// ---- 始める、止める ----------------------------------------------------------------------------
function run(b) {
  const at = b.atEnd()
    ? b.program.first
    : b.expr.peek() === Star
      ? b.target()
      : b.program.line(b.expr.integer(1, LastLine, Fault.IllegalLine));
  b.prepareRun();
  b.jump(at);
}
function end(b) {
  b.finishProgram();
  throw new Finish();
}
function stop(b) {
  b.interrupt();
}
function cont(b) {
  if (!b.cont) throw new BasicError(Fault.CantContinue);
  const { cont: at } = b;
  Object.assign(b, at, { cont: null, running: true, jumped: true });
  b.expr.source = null;
  b.busy(true);
}

// ---- プログラムの編集 --------------------------------------------------------------------------
function new_(b) {
  b.program.clear();
  b.vars.clear(); // A〜Z と A$〜Z$ も消す（純正と同じ）
  b.resetRun();
}
function list(b) {
  const { program, expr } = b;
  let at = program.first;
  if (!b.atEnd()) at = expr.peek() === Star ? b.target() : program.find(expr.integer(0, 65535, Fault.IllegalLine));
  if (program.empty) return;
  if (program.atEnd(at)) throw new BasicError(Fault.UndefinedLine);
  b.view.show(at);
  throw new Finish(false);
}
/** DELETE 行[-[行]]、DELETE -行。 */
function delete_(b) {
  const { expr, program } = b,
    number = () => expr.integer(1, LastLine, Fault.IllegalLine);
  let from = 1,
    to = LastLine;
  if (expr.accept(Minus)) to = number();
  else {
    from = to = number();
    if (expr.accept(Minus)) to = b.atEnd() ? LastLine : number();
  }
  if (from > to) throw new BasicError(Fault.BadLine);
  program.remove(from, to);
  b.forgetPlaces();
}
/** RENUM [新しい行番号][,[元の行番号][,増分]]。 */
function renum(b) {
  const { expr } = b,
    number = () => expr.integer(1, LastLine, Fault.IllegalLine);
  let fresh = 10,
    old = 0,
    step = 10;
  if (!b.atEnd()) {
    if (expr.peek() !== Comma) fresh = number();
    if (expr.accept(Comma)) {
      if (expr.peek() !== Comma) old = number();
      if (expr.accept(Comma)) step = number();
    }
  }
  renumber(b, fresh, old, step);
  b.forgetPlaces();
}
/** 行番号を付け直す（飛び先の 1Fh の行番号も直す）。 */
function renumber(b, first, old, step) {
  const { program } = b,
    lines = [...program.lines()];
  if (!lines.length) return;
  const numbers = new Map();
  let number = first;
  for (const at of lines) {
    const n = program.number(at);
    if (n < old) {
      numbers.set(n, n);
      if (n >= first) throw new BasicError(Fault.Renum);
      continue;
    }
    if (number > LastLine) throw new BasicError(Fault.Renum);
    numbers.set(n, number);
    number += step;
  }
  const out = [];
  for (const at of lines) {
    const body = [...program.body(at)];
    for (const { code, at: i } of elements(body))
      if (code === Mark.Line) {
        const fresh = numbers.get((body[i + 1] << 8) | body[i + 2]);
        if (fresh === undefined) continue; // ない行への飛び先は、そのまま
        body[i + 1] = fresh >> 8;
        body[i + 2] = fresh & 0xff;
      }
    const n = numbers.get(program.number(at));
    out.push(n >> 8, n & 0xff, body.length + 1, ...body, Mark.End);
  }
  program.replace(out);
}

// ---- 変数 --------------------------------------------------------------------------------------
function dim(b) {
  const { expr, vars } = b;
  do {
    const { key, type } = expr.name();
    expr.expect(0x28);
    const dims = expr.indices();
    const width = expr.accept(0x2a) ? expr.integer(1, 255) : undefined;
    vars.dim(key, type, dims, width);
  } while (expr.accept(Comma));
}
function erase(b) {
  do b.vars.erase(b.expr.name().key);
  while (b.expr.accept(Comma));
}
function clear(b) {
  b.vars.clear();
  b.data = null;
}
function let_(b) {
  b.assign();
}

// ---- 画面、音、キー ----------------------------------------------------------------------------
function cls(b) {
  b.m.screen.clear();
}
function locate(b) {
  const { expr, m } = b;
  if (!b.atEnd()) {
    if (expr.peek() !== Comma) m.screen.x = expr.integer(0, Columns - 1);
    if (expr.accept(Comma)) m.screen.y = expr.integer(0, Rows - 1);
  }
}
function wait(b) {
  b.waitKey = b.atEnd();
  b.wait = b.waitKey ? 0 : word(b);
}
/** BEEP 回数[,[音程][,長さ]]：ポート 18h のビット 6 を、音程の半分の周期ごとに反転する。 */
function* beep(b) {
  const { expr, m } = b;
  let count = word(b),
    tone = UsualTone,
    length = UsualLength;
  if (expr.accept(Comma)) {
    if (expr.peek() !== Comma && !b.atEnd()) tone = expr.integer(0, 255);
    if (expr.accept(Comma)) length = expr.integer(0, 65279);
  }
  yield Math.max(1, Math.round(b.cost));
  b.cost = 0;
  const half = Math.round(((ToneBase + ToneStep * tone) * 8e6) / ToneClock / 2),
    level = on => m.portWrite(0x18, on ? 0x40 : 0);
  try {
    for (; count > 0 && !m.keys.broken; count--) {
      for (let i = 0; i < length && !m.keys.broken; i++) {
        level(true);
        yield half;
        level(false);
        yield half;
      }
      if (count > 1) yield ms(40);
    }
  } finally {
    level(false);
  }
}
const angle = unit => b => b.setAngle(unit);

// ---- 機械語とメモリ ----------------------------------------------------------------------------
function poke(b) {
  const { expr, m } = b;
  let at = expr.address();
  if (expr.peek() !== Comma) syntax();
  while (expr.accept(Comma)) {
    m.w8(at, expr.integer(0, 255));
    at = (at + 1) & 0xffff;
    b.cost += ms(0.3);
  }
}
function out(b) {
  const { expr, m } = b,
    port = expr.integer(0, 255);
  expr.expect(Comma);
  m.portWrite(port, expr.integer(0, 255));
}
function* call(b) {
  yield* b.call(b.expr.address());
}
/** MON：機械語モニタに入る。直接実行だけで、後ろには何も書けない（純正で、プログラムの中は ERROR 12、後ろに続けると 10）。 */
function mon(b) {
  if (b.running) throw new BasicError(Fault.Mode);
  if (b.expr.peek() !== Mark.End) syntax();
  b.mode = Mode.Mon;
  b.monitor.open();
}
/** 文の終わりまで読み飛ばす（ここでは働かない文）。 */
const ignore = b => b.skipStatement();

/** キーワードの番号 → 文の働き。 */
export const Statements = new Map(
  Object.entries({
    PRINT: print,
    LPRINT: lprint,
    USING: using,
    INPUT: input,
    READ: read,
    DATA: ignore,
    RESTORE: restore,
    LET: let_,
    GOTO: goto_,
    GOSUB: gosub,
    RETURN: return_,
    FOR: for_,
    NEXT: next,
    IF: if_,
    ELSE: else_,
    REM: rest,
    ENDIF: () => {},
    ON: on,
    REPEAT: repeat,
    UNTIL: until,
    WHILE: while_,
    WEND: wend,
    SWITCH: switch_,
    CASE: caseEnd,
    DEFAULT: caseEnd,
    ENDSWITCH: endswitch,
    RUN: run,
    END: end,
    STOP: stop,
    CONT: cont,
    TRON: () => {},
    TROFF: () => {},
    NEW: new_,
    LIST: list,
    DELETE: delete_,
    RENUM: renum,
    DIM: dim,
    ERASE: erase,
    CLEAR: clear,
    RANDOMIZE: b => b.expr.randomize(),
    CLS: cls,
    LOCATE: locate,
    WAIT: wait,
    BEEP: beep,
    DEGREE: angle(Angle.Deg),
    RADIAN: angle(Angle.Rad),
    GRAD: angle(Angle.Grad),
    PSET: b => pset(b, Dot.Set),
    PRESET: b => pset(b, Dot.Clear),
    LINE: line,
    CIRCLE: circle,
    PAINT: paint,
    GCURSOR: gcursor,
    GPRINT: gprint,
    POKE: poke,
    OUT: out,
    CALL: call,
    MON: mon,
    // 周りの機器（プリンター、11 ピン、パスワード）は、ここでは何もしない
    PIOSET: ignore,
    PIOPUT: ignore,
    SPOUT: ignore,
    PASS: ignore,
  }).map(([name, work]) => [T[name], work]),
);

/** 直接実行できない文（純正の ROM で ERROR 12 になったもの）。 */
export const ProgramOnly = new Set(
  ["CLS", "LOCATE", "GOSUB", "RETURN", "FOR", "NEXT", "IF", "END", "STOP", "READ", "RESTORE", "DATA", "LET", "ON"]
    .concat(["REPEAT", "UNTIL", "WHILE", "WEND", "SWITCH", "CASE", "DEFAULT", "ENDSWITCH", "ENDIF", "REM", "INPUT"])
    .map(name => T[name]),
);
/** PRO モードだけの文と、RUN モードだけの文。 */
export const ProOnly = new Set(["LIST", "NEW", "DELETE", "RENUM", "AUTO"].map(name => T[name]));
export const RunOnly = new Set(["RUN", "CONT", "GOTO", "LET"].map(name => T[name]));
