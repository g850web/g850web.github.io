// キー入力（docs/js/keyboard.js の KeyInput）の画面の SHIFT を Node で確かめる。本体は押したキーを覚えるだけの作り物。
//   node tests/keys.test.mjs
import { KeyInput, Codes } from "../docs/js/keyboard.js";

let failures = 0;
/**
 * 結果を 1 行出し、失敗なら数える。
 * @param {any} got 出たもの。
 * @param {any} want 出るはずのもの。
 * @param {string} what 何を確かめたか。
 */
function check(got, want, what) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? "ok   " : "FAIL ") + what + (ok ? "" : `\n     出た ${JSON.stringify(got)}\n     期待 ${JSON.stringify(want)}`));
  if (!ok) failures++;
}

/** 押されているキーを覚えるだけの本体。 */
const core = {
  cycles: 0,
  down: new Set(),
  key(code, down) {
    if (down) this.down.add(code);
    else this.down.delete(code);
  },
  run(cycles) {
    this.cycles += cycles;
  },
  release() {
    this.down.clear();
  },
};
const input = new KeyInput(() => core);
/** 待ち行列を送り終え、SHIFT が押されているかを返す。 */
const shiftDown = () => {
  while (!input.idle) input.run(100000);
  return core.down.has(Codes.SHIFT);
};

// 短く押しただけなら、指を離しても次のキーまで押したまま（文字を打つため）。
input.toggleModifier("SHIFT");
input.modifierUp("SHIFT", false);
check(shiftDown(), true, "短く押した SHIFT は離しても押したまま");
input.tap(Codes.A);
check(shiftDown(), false, "次のキーのあとで離れる");

// 長く押したら、指を離すと離れる。
input.toggleModifier("SHIFT");
input.modifierUp("SHIFT", true);
check(shiftDown(), false, "長く押した SHIFT は離すと離れる");

// 押している間にほかのキーを押し終えても、指で押している SHIFT は残り、指を離すと離れる。
input.toggleModifier("SHIFT");
input.hold("p2", Codes.A);
input.unhold("p2");
check(shiftDown(), true, "押している間は、ほかのキーを離しても押したまま");
input.modifierUp("SHIFT", false);
check(shiftDown(), false, "ほかのキーを押したあとは、短くても離すと離れる");

// ほかのキーを押したまま SHIFT を押したときも、離すと離れる。
input.hold("p2", Codes.A);
input.toggleModifier("SHIFT");
input.modifierUp("SHIFT", false);
input.unhold("p2");
check(shiftDown(), false, "ほかのキーを押したまま押した SHIFT は離すと離れる");

console.log(failures ? `${failures} failed` : "keys ok");
process.exit(failures ? 1 : 0);
