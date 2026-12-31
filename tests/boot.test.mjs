// 本体が起動し、BASIC の直接計算ができるかを Node で確かめる。ROM のファイルを引数に渡す（PC-G850 系・E200 系・G813・G815）。
//   node tests/boot.test.mjs ROM のファイル
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import createG850 from "../docs/g850core.js";
import { Core, Width } from "../docs/js/core.js";
import { KeyInput, Codes } from "../docs/js/keyboard.js";

if (!process.argv[2]) {
  console.log("skip: give a ROM file");
  process.exit(0);
}
const mod = await createG850();
const core = new Core(mod, new Uint8Array(readFileSync(process.argv[2])));
const input = new KeyInput(() => core);

/**
 * 液晶の 144×48（32 行の機種は 144×32）ドットを文字の絵にする（点灯は #、消灯は .）。
 * @param {Core} core 本体。
 * @returns {string} 行ごと（各行の右端の . と、最後の空行は省く）。
 */
export function art(core) {
  const p = core.pixels();
  let s = "";
  for (let y = 0; y < core.height; y++) {
    let line = "";
    for (let x = 0; x < Width; x++) line += p[y * Width + x] ? "#" : ".";
    s += line.replace(/\.+$/, "") + "\n";
  }
  return s.replace(/\n+$/, "");
}
const sec = s => input.run(Math.round(core.clockHz * s));
console.log(core.family, core.clockHz, "Hz", core.height, "rows", core.basicKey, core.keywords?.length ?? "G850 table");
const t0 = performance.now();
sec(2);
console.log("boot", (performance.now() - t0).toFixed(0), "ms for 2 s");
console.log(art(core));
// 初めての起動は RAM が空で「MEMORY CLEAR O.K.?」を聞くので Y で答える。
input.paste("Y");
input.tap(Codes.ENTER);
while (!input.idle) sec(0.1);
sec(1);
input.tap(Codes[core.basicKey]);
while (!input.idle) sec(0.1);
input.paste("PRINT 1+2\n");
while (!input.idle) sec(0.1);
sec(0.5);
const after = art(core);
console.log(after);
assert.ok(after.length > 0, "the screen shows something");
assert.ok(core.pixels().subarray(Width * core.height).every(v => v === 0), "rows below the glass stay off");
const state = core.snapshot();
assert.ok(state && core.restore(state), "state round trip");
const t1 = performance.now();
sec(10);
console.log("speed", (10000 / (performance.now() - t1)).toFixed(1), "x real time");
