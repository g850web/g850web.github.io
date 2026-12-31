// ROM を使っているときの機械語の読み込み（docs/js/romload.js）を Node で確かめる。ROM のファイルを引数に渡す。
//   node tests/romload.test.mjs ROM のファイル
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import createG850 from "../docs/g850core.js";
import { Core } from "../docs/js/core.js";
import { KeyInput, Codes } from "../docs/js/keyboard.js";
import { romLoad, romLoadPackage } from "../docs/js/romload.js";
import { parsePackage } from "../docs/js/package.js";
import { sourceImage } from "../docs/js/basicfile.js";

if (!process.argv[2]) {
  console.log("skip: give a ROM file");
  process.exit(0);
}
const core = new Core(await createG850(), new Uint8Array(readFileSync(process.argv[2])));
const input = new KeyInput(() => core);
const sec = s => input.run(Math.round(core.clockHz * s));
const idle = () => {
  while (!input.idle) sec(0.05);
  sec(0.3);
};
const word = at => {
  const b = core.dump(at, 2);
  return b[0] | (b[1] << 8);
};
/** romLoad を終わるまで動かす。 */
async function load(parts, run) {
  let result;
  const done = romLoad(input, parts, run).then(r => (result = r));
  for (let i = 0; result === undefined && i < 400; i++) {
    sec(0.05);
    await null;
  }
  await done;
  idle();
  return result;
}
const type = text => {
  input.paste(text);
  idle();
};

sec(2);
type("Y\n"); // 初めての起動は「MEMORY CLEAR O.K.?」を聞く
// BASIC のプログラム（区画を広げると ROM が後ろへずらす）を入れておき、ずれても壊れないかを見る。
input.tap(Codes[core.basicKey]);
idle();
if (!(core.symbols() & 2)) input.tap(Codes[core.basicKey]); // 行は PRO モードで打つ（RUN モードでは入らない）
idle();
assert.ok(core.symbols() & 2, "PRO mode");
type("NEW\n");
const typed = [`5 IF A=1 THEN 10 ELSE GOSUB 20:CLS`];
for (let n = 10; n <= 400; n += 10) typed.push(`${n} PRINT "${"X".repeat(40)}"`);
for (const line of typed) type(`${line}\n`);
const start = word(0x79e1),
  end = word(0x79e3),
  program = core.dump(start, end - start + 1);
// ROM が打った行をしまった形と、読み込みで作る形（ROM の命令の表で）が同じか。= は機種ごとのキーで打つ。
assert.deepEqual([...program.subarray(1, -1)], [...sourceImage(typed.join("\n"), core.keywords).basic], "typed lines match the tokenizer");

// A を表示して戻る：LD A,41h / CALL BE62h / RET
const code = Uint8Array.of(0x3e, 0x41, 0xcd, 0x62, 0xbe, 0xc9);
assert.equal(await load([{ at: 0x100, data: Uint8Array.of() }], null), "empty");
assert.equal(await load([{ at: 0xff, data: code }], null), "range");
assert.equal(await load([{ at: 0x100, data: code }, { at: 0x7ff0, data: new Uint8Array(0x20) }], null), "range");

// 長い区画：プログラムを大きく動かす。
const big = new Uint8Array(0x2000).map((_, i) => (i * 7) & 0xff);
big.set(code);
assert.equal(await load([{ at: 0x100, data: big }], 0x100), null);
assert.equal(word(0x7ffe), 0x2100, "区画の終わり＋1");
assert.deepEqual(core.dump(0x100, big.length), big, "書いた機械語");
assert.equal(word(0x79e1), start + 0x2000, "BASIC の始まりがずれる");
assert.deepEqual(core.dump(word(0x79e1), program.length), program, "BASIC のプログラムは壊れない");
assert.equal(core.symbols() & 3, 0, "モニタのまま");

// 走っているプログラムを止め、足りている区画には USER で区画を出すだけ（区画は縮めない）。
input.tap(Codes[core.basicKey]); // モニタから RUN、もう 1 回で PRO
input.tap(Codes[core.basicKey]);
idle();
assert.equal(core.symbols() & 3, 2, "PRO");
type("NEW\n10 GOTO 10\n");
input.tap(Codes[core.basicKey]);
idle();
type("RUN\n");
assert.equal(await load([{ at: 0x200, data: code }], null), null);
assert.equal(word(0x7ffe), 0x2100, "区画は変えない");
assert.deepEqual(core.dump(0x200, code.length), code);

// 入りきらない：ROM が MEMORY ERROR を出し、区画はそのまま。
assert.equal(await load([{ at: 0x100, data: new Uint8Array(0x7f00) }], null), "memory");
assert.equal(word(0x7ffe), 0x2100);

// エラーを出したモニタからも読み込める（CLS で消す）。
assert.equal(await load([{ at: 0x100, data: code }], 0x100), null);

// ---- .g850：BASIC を替え、区画を広げ（ROM がプログラムをずらす）、RUN で機械語と BASIC が動く ----
idle();
input.tap(Codes[core.basicKey]);
idle();
for (let i = 0; i < 3 && !(core.symbols() & 2); i++) {
  input.tap(Codes[core.basicKey]);
  idle();
}
type("NEW\n10 CALL &H100\n20 POKE &H120,42\n");
const lines = core.dump(word(0x79e1) + 1, word(0x79e3) - word(0x79e1) - 1),
  file = Uint8Array.of(0x47, 0x38, 0x35, 0x30, 1, 0, 0x00, 0x30, code.length, 0, lines.length, 0, ...code, ...lines);
type("NEW\n10 PRINT 0\n");
assert.equal(await load([{ at: 0x100, data: code }], null), null); // モニタに入る
type("USER00FF\n");
input.tap(Codes[core.basicKey]);
idle();
assert.equal(word(0x7ffe), 0x100, "区画を返した");
let packed;
const going = romLoadPackage(input, parsePackage(file), "RUN").then(r => (packed = r));
for (let i = 0; packed === undefined && i < 400; i++) {
  sec(0.05);
  await null;
}
await going;
idle();
sec(1);
assert.equal(packed, null);
assert.equal(word(0x7ffe), 0x3100, ".g850 の区画");
assert.deepEqual(core.dump(0x100, code.length), code, ".g850 の機械語");
// ROM がずらした前のプログラムが区画に残らない（ファイルで省いた終わりの 00h も書く）
assert.deepEqual([...core.dump(0x100 + code.length, 0x20 - code.length)], Array(0x20 - code.length).fill(0), ".g850 の区画の残り");
assert.deepEqual(core.dump(word(0x79e1) + 1, lines.length), lines, ".g850 の BASIC");
assert.equal(core.dump(0x120, 1)[0], 42, "RUN で BASIC が動いた");
console.log(".g850 ok");
console.log("romload ok");
