// 内蔵の本体（ROM を使わない BuiltinCore）の BASIC・編集・機械語の呼び出し・状態の保存を Node で確かめる。
// 期待する表示は、純正の ROM を同じエミュレータで動かして出たもの。使い方：node tests/builtin.test.mjs
import createG850 from "../docs/g850core.js";
import { CpuHz } from "../docs/js/core.js";
import { KeyInput, Codes } from "../docs/js/keyboard.js";
import { BuiltinCore } from "../docs/js/builtin/machine.js";
import { R } from "../docs/js/builtin/cpu.js";
import { Font } from "../docs/js/builtin/font.js";
import { parseHex } from "../docs/js/builtin/monitor.js";
import { parsePackage, runCommand } from "../docs/js/package.js";

let failed = false;
/**
 * 結果を 1 行出す。
 * @param {string} what 確かめたこと。
 * @param {any} got 出たもの。
 * @param {any} want 出るはずのもの。
 */
function check(what, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(ok ? "ok  " : "FAIL", what, ok ? "" : `\n     出た ${JSON.stringify(got)}\n     期待 ${JSON.stringify(want)}`);
  failed ||= !ok;
}

const mod = await createG850();
let core = new BuiltinCore(mod);
const input = new KeyInput(() => core);
const sec = s => input.run(Math.round(CpuHz * s));
/** キーを送り終えるまで進め、少し待つ。BUSY が点いている間（PAINT などの時間）も待つ。 */
const settle = () => {
  while (!input.idle) sec(0.05);
  sec(0.3);
  for (let i = 0; i < 100 && core.symbols() & 0x8000; i++) sec(0.1);
};
/** 画面の 6 行（右の空白を除く）。 */
const rows = () =>
  [0, 1, 2, 3, 4, 5].map(r => String.fromCharCode(...core.screen.text.subarray(r * 24, r * 24 + 24)).trimEnd());
/** 打って、終わるまで進める。 */
const type = text => {
  input.paste(text);
  settle();
};
const tap = name => {
  input.tap(Codes[name]);
  settle();
};
/** RUN か PRO にする（画面を消してから）。 */
const mode = which => {
  tap("CLS");
  const bit = which === "PRO" ? 2 : 1;
  for (let i = 0; i < 3 && !(core.symbols() & bit); i++) tap("BASIC");
  tap("CLS");
};
sec(1);

// ---- 計算 ------------------------------------------------------------------------------------
mode("RUN");
type("7 MOD 4*2\n");
check("* は MOD より先", rows().slice(0, 2), ["7 MOD 4*2", "                      7."]);
tap("CLS");
type("9 MOD 4\\2\n");
check("¥ は MOD より先", rows()[1], "                      1.");
tap("CLS");
type("1+\n");
check("エラーの表示", rows().slice(0, 2), ["1+", "ERROR 10"]);
tap("LEFT");
check("← でエラーの下に呼び戻す", rows()[2], "1+");
tap("CLS");

// ---- プログラム ------------------------------------------------------------------------------
mode("PRO");
type("NEW\n");
for (const line of [
  "10 FOR A=1 TO 3",
  "20 IF A=2 THEN",
  '30 PRINT "TWO";',
  '40 IF A>0 THEN PRINT "P";',
  "50 ELSE",
  "60 IF A=3 THEN",
  '70 PRINT "THREE";',
  "80 ELSE",
  '90 PRINT "ONE";',
  "100 ENDIF",
  "110 ENDIF",
  "120 NEXT A",
])
  type(line + "\n");
mode("RUN");
type("RUN\n");
check("IF...THEN...ELSE...ENDIF", rows().slice(0, 3), ["RUN", "ONETWOPTHREE", ">"]);

// ---- PRO モードで直す ------------------------------------------------------------------------
mode("PRO");
type("NEW\n");
type("10 PRINT 1\n");
type("20 PRINT 2\n");
tap("CLS");
type("LIST\n");
tap("RIGHT"); // 中身の初め（P）に来る
for (let i = 0; i < 6; i++) tap("RIGHT");
type("5");
tap("ENTER");
check("直す形と、ENTER の後", rows().slice(0, 2), ["10 PRINT 5", "20 PRINT 2"]);
type("3");
tap("ENTER");
tap("CLS");
type("LIST\n");
check("次の行も直せる", rows().slice(0, 3), ["10:PRINT 5", "20:PRINT 2", "30:PRINT 2"]);

// ---- 点と線 ----------------------------------------------------------------------------------
mode("RUN");
type("CLS\n");
tap("CLS");
type("PAINT(100,30),3\n");
const p = core.pixels(),
  dots = [];
for (let x = 10; x < 18; x++) dots.push(p[20 * 144 + x]);
check("PAINT の模様 3（x+y が 4 の倍数）", dots, [0, 0, 1, 0, 0, 0, 1, 0]);

// ---- 機械語から ROM の入口を呼ぶ -------------------------------------------------------------
// 6000h：LD HL,6020h  LD DE,0300h  LD B,5  CALL BFF1h  LD (6030h),HL  LD (6032h),DE  LD (6034h),BC  RET
tap("CLS");
type(
  "POKE &H6000,&H21,&H20,&H60,&H11,0,3,6,5,&HCD,&HF1,&HBF,&H22,&H30,&H60,&HED,&H53,&H32,&H60,&HED,&H43,&H34,&H60,&HC9\n",
);
tap("CLS");
type("POKE &H6020,72,69,76,76,79\n");
tap("CLS");
type("CALL &H6000\n");
check("BFF1h の表示", rows()[3], "HELLO");
check("BFF1h の戻り値（HL、DE、BC）", [...core.dump(0x6030, 6)], [0x24, 0x60, 4, 3, 0, 0]);
// 字の形を ROM から読む（純正で試した置き方）：頁 4 にし、FFD4h の番地＋(41h−10h)×5 から A の 5 列を 6040h へ写す。
// LD A,4  OUT (69h),A  LD HL,(FFD4h)  LD DE,00F5h  ADD HL,DE  LD DE,6040h  LD BC,5  LDIR  LD A,(7900h)  OUT (69h),A  RET
tap("CLS");
type("POKE &H6000,&H3E,4,&HD3,&H69,&H2A,&HD4,&HFF,&H11,&HF5,0,&H19,&H11,&H40,&H60,1,5,0,&HED,&HB0,&H3A,0,&H79,&HD3,&H69,&HC9\n");
tap("CLS");
type("CALL &H6000\n");
check("頁 4 の FFD4h から字の形が読める", [...core.dump(0x6040, 5)], [...Font.subarray(0x41 * 6, 0x41 * 6 + 5)]);

// ---- 状態の保存 ------------------------------------------------------------------------------
tap("CLS");
type("A=12\n");
const state = core.snapshot();
core.dispose();
core = new BuiltinCore(mod);
check("状態を戻せる", core.restore(state), true);
tap("CLS");
type("A*2\n");
check("戻した変数", rows()[1], "                     24.");
// ROM なしのリセットは、聞かずに RAM も消す（プログラムと変数が残らない）。
mode("PRO");
type("10 PRINT 1\n");
core.reset();
settle();
mode("RUN");
type("A\n");
const afterReset = rows()[1];
mode("PRO");
type("LIST\n");
check("リセットで RAM が消える（変数とプログラム）", [afterReset, rows().some(r => r.includes("PRINT 1"))], ["                      0.", false]);

// ---- 前に見つかった不具合 --------------------------------------------------------------------
mode("RUN");
type("PI*PI\n");
check("PI*PI（キーワードの後ろの * をラベルにしない）", rows()[1], "             9.869604401");
tap("CLS");
type("RND 0<1\n");
check("RND 0 は 0〜1 の数", rows()[1], "                     -1.");
tap("CLS");
type("Y=1/3\n");
tap("CLS");
type("(-8)^Y\n");
check("負の数の、10 桁に丸めた 1/3 乗（実機は -2）", rows()[1], "                     -2.");
tap("CLS");
type("HTN -230\n");
check("HTN -230 は ERROR 22（実機と同じ）", rows()[1], "ERROR 22");
tap("CLS");
type("CIRCLE(72,24),1,0,360,32744\n");
check("CIRCLE の縦が座標の範囲を越えると ERROR 33", rows()[2], "ERROR 33");
tap("CLS");
const sp = core.reg(R.SP);
for (let i = 0; i < 3; i++) {
  type("CALL &H8004\n");
  tap("CLS");
}
check("Stub の番地を CALL しても、スタックが減らない", core.reg(R.SP), sp);

mode("PRO");
type("NEW\n");
type(`10 REM ${"A".repeat(150)}B\n`);
const length = () => core.dump(core.basic.program.find(10) + 2, 1)[0];
const before = length();
tap("CLS");
type("LIST\n");
tap("RIGHT");
tap("ENTER");
check("画面に入りきらない長い行を直しても、後ろが残る", length(), before);
tap("CLS");
type("NEW\n");
type('10 PRINT "ABCDEFGHIJKLM"\n');
type("20 A=1\n");
tap("CLS");
type("LIST\n");
for (let i = 0; i < 22; i++) tap("RIGHT"); // → 1 回で直す形（行番号の後ろ）に入り、21 回で行の終わり
type("Z");
tap("ENTER");
tap("CLS");
type("LIST\n");
check("24 文字の行の終わりで打っても、次の行は変わらない", rows().slice(0, 3), ['10:PRINT "ABCDEFGHIJKLM"', "  Z", "20:A=1"]);
type("NEW\n");
for (const line of ["10 A=1:SWITCH A", '20 CASE 1,"X:Y":PRINT "ONE"', "30 ENDSWITCH", "40 END", "50 *AB:PRINT 2:END"]) type(line + "\n");
mode("RUN");
type("RUN\n");
check("CASE の残りの値の、文字列の中の「:」", rows().slice(0, 2), ["RUN", "ONE"]);
tap("CLS");
type("RUN *AB\n");
check("RUN *ラベル（実機と同じ）", rows().slice(0, 2), ["RUN *AB", "                      2."]);

// 機械語がキーを待っている間に保存して戻しても、待ちから続く（BCFDh で読んだキーを 6100h に書く）
tap("CLS");
type("POKE &H6000,&HCD,&HFD,&HBC,&H32,0,&H61,&HC9\n");
const keyWaitResult = restoreBetween => {
  tap("CLS");
  type("POKE &H6100,0\n");
  tap("CLS");
  input.paste("CALL &H6000\n");
  settle();
  if (restoreBetween) {
    const saved = core.snapshot();
    core.dispose();
    core = new BuiltinCore(mod);
    core.restore(saved);
    sec(0.3);
  }
  tap("A");
  return core.dump(0x6100, 1)[0];
};
const plain = keyWaitResult(false);
check("キー待ちの機械語を、保存して戻しても続けられる", [plain !== 0, keyWaitResult(true)], [true, plain]);

/** 今の状態を保存して、新しい本体に戻す（ページを読み込み直したのと同じ）。 */
const reload = () => {
  const saved = core.snapshot();
  core.dispose();
  core = new BuiltinCore(mod);
  const ok = core.restore(saved);
  sec(0.3);
  return ok;
};
// ROM の入口（BE62h）を呼び続ける機械語は、保存して戻しても動き続ける（6100h を数え上げる）
tap("CLS");
type("POKE &H6000,&H3E,&H41,&H11,0,0,&HCD,&H62,&HBE,&H21,0,&H61,&H34,&H18,&HF2\n");
tap("CLS");
input.paste("CALL &H6000\n");
settle();
let resumed = 0;
for (let i = 0; i < 20; i++) {
  reload();
  const a = core.dump(0x6100, 1)[0];
  sec(0.05);
  if (core.dump(0x6100, 1)[0] !== a) resumed++;
}
check("ROM の入口を呼ぶ機械語は、保存して戻しても続く", resumed, 20);
core.dispose();
core = new BuiltinCore(mod);
sec(1);

check("壊れた保存データは断る", [core.restore(new Uint8Array([0x47, 0x38, 0x4a, 0x53])), core.restore(new Uint8Array([...new TextEncoder().encode('{"version":1}'), 13, 0, 0, 0, ...new TextEncoder().encode("G8JS")]))], [false, false]);

mode("PRO");
type("NEW\n");
type('10 PRINT "HELLO\n');
tap("CLS");
type("LIST\n");
for (let i = 0; i < 13; i++) tap("RIGHT");
type(" WORLD");
tap("RIGHT"); // 行の終わりからは、次の段の左端へ（行は入れない）
check("行の終わりで →：次の段へ", core.basic.view.cursor && [core.basic.view.cursor.row, core.basic.view.cursor.col], [1, 0]);
tap("UP");
tap("ENTER");
tap("CLS");
type("LIST\n");
check("直すとき、行の終わりに打った空白が残る", rows()[0], '10:PRINT "HELLO WORLD');
// 直している途中で、ほかのタブの状態に切り替わっても、直していた行で上書きしない
const other = core.snapshot();
tap("CLS");
type("LIST\n");
tap("RIGHT");
type("Z");
core.restore(other);
sec(0.3);
tap("ENTER");
tap("CLS");
type("LIST\n");
check("ほかのタブの状態に切り替えたあと、古い行で上書きしない", rows()[0], '10:PRINT "HELLO WORLD');

// 動いているプログラムを保存して戻すと、CONT で今の文から続く
type("NEW\n");
type("10 FOR I=1 TO 3\n");
type('20 INPUT "N";A\n');
type("30 PRINT A*I;\n");
type("40 NEXT I\n");
mode("RUN");
input.paste("RUN\n");
settle();
type("5\n");
check("INPUT は今の位置に出す（保存の前。純正と同じ）", rows().slice(0, 3), ["RUN", "N5", "5.N"]);
reload();
tap("CLS");
type("CONT\n");
type("6\n");
type("7\n");
check("戻したあと CONT で、INPUT から続く（FOR の枠も残る）", rows().slice(0, 4), ["CONT", "N6", "12.N7", "21."]);

// INPUT の文字列が一番下の行に入りきらなければ、画面を送る（純正と同じ）
mode("PRO");
type("NEW\n");
type("10 FOR I=1 TO 5:PRINT I:NEXT I\n");
type('20 INPUT "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123",A\n');
mode("RUN");
input.paste("RUN\n");
settle();
check("INPUT の長い文字列を、一番下で折り返す", rows().slice(4, 6), ["ABCDEFGHIJKLMNOPQRSTUVWX", "YZ0123"]);
tap("ON/BRK");
tap("CLS");

// 何も打たずに ENTER（どれも純正で見た画面）
mode("RUN");
type("\n");
type("\n");
check("プロンプトで ENTER：次の行に「>」", rows().slice(0, 3), [">", ">", ">"]);
mode("PRO");
type("NEW\n");
type('10 INPUT "X";A,"Y";B\n');
type("20 PRINT A;B\n");
mode("RUN");
input.paste("RUN\n");
settle();
type("\n");
check("INPUT で ENTER：残りの変数は聞かない", rows().slice(0, 4), ["RUN", "X", "0.0.", ">"]);
type("C=3\n");
mode("PRO");
type("NEW\n");
mode("RUN");
type("C\n");
check("NEW で A〜Z も消える", rows()[1], "                      0.");

// 大きな CIRCLE（描き終えるのに約 49 秒）も、ON/BRK で止まり、CONT は次の文から（純正で見た）
mode("PRO");
type("NEW\n");
type("10 CIRCLE(72,24),2000:PRINT 7\n");
mode("RUN");
input.paste("RUN\n");
sec(0.5);
tap("ON/BRK");
type("CONT\n");
check("CIRCLE の途中で ON/BRK", rows().slice(0, 4), ["RUN", "BREAK IN 10", "CONT", "                      7."]);

// ---- 機械語モニタ（どれも純正で見た画面と番地）---------------------------------------------
const word = a => core.dump(a, 2)[0] | (core.dump(a, 2)[1] << 8);
const layout = () => [0x7ffe, 0x7973, 0x7975, 0x79e1, 0x79e3].map(word);
mode("PRO");
type("NEW\n10 A=1\n");
mode("RUN");
type("MON\n");
check("MON", rows().slice(0, 2), ["MACHINE LANGUAGE MONITOR", "*"]);
type("USER01FF\n");
check("USER01FF", rows().slice(1, 4), ["*USER01FF", "FREE:0100-01FF", "*"]);
check("USER01FF で区画がずれる", layout(), [0x200, 0x219, 0x21a, 0x21b, 0x223]);
type("USER7FFF\n");
check("入りきらない USER は MEMORY ERROR", rows()[4], " MEMORY ERROR");
tap("CLS");
type("USERXYZ\n");
check("16 進でなければ SYNTAX ERROR", rows()[1], " SYNTAX ERROR");
tap("CLS");
core.store(0x100, [0x3e, 0x41, 0xcd, 0x62, 0xbe, 0xc9]); // LD A,'A'：CALL BE62h：RET
type("G0100\n");
check("G で呼んで、戻ると「*」", rows().slice(0, 2), ["AG0100", "*"]);
tap("BASIC");
mode("PRO");
type("LIST\n");
check("ずらした BASIC のプログラム", rows()[0], "10:A=1");
mode("RUN");
type("MON\n");
type("USER00FF\n");
check("USER00FF で区画をなくす", layout(), [0x100, 0x119, 0x11a, 0x11b, 0x123]);
tap("BASIC");

// ---- 機械語の読み込み（画面のメニューから）--------------------------------------------------
check("インテル HEX を読む", parseHex(":03010000AABBCCCB\r\n:00000001FF\r\n"), [{ at: 0x100, data: [0xaa, 0xbb, 0xcc] }]);
let bad = "";
try {
  parseHex(":03010000AABBCC00\n");
} catch (error) {
  bad = error.message;
}
check("チェックサムの違う HEX は断る", bad, "line 1: checksum");
check("0100h より前には置かない", core.load([{ at: 0xff, data: [0] }], null), "range");
check("読み込んで呼ぶ", core.load([{ at: 0x100, data: [0x3e, 0x42, 0xcd, 0x62, 0xbe, 0xc9] }], 0x100), null);
settle();
check("読み込んだ区画と、呼んだ結果", rows().slice(0, 5), ["BACHINE LANGUAGE MONITOR", "*USER", "FREE:0100-0105", "*G0100", "*"]);
check("区画は 0100h〜0105h", layout()[0], 0x106);
tap("CLS");
const inMonitor = core.snapshot();
core.dispose();
core = new BuiltinCore(mod);
core.restore(inMonitor);
type("USER\n");
check("モニタにいるまま、保存して戻せる", rows().slice(0, 3), ["*USER", "FREE:0100-0105", "*"]);

// ---- .g850（PC 版の「.g850保存」の形：機械語の区画と BASIC のプログラム）---------------------------
tap("BASIC");
mode("PRO");
type("NEW\n10 CALL &H100\n20 PRINT 6*7\n");
const lines = core.read(word(0x79e1) + 1, word(0x79e3) - word(0x79e1) - 1),
  // B を表示して戻る：LD A,42h / CALL BE62h / RET
  pkgCode = [0x3e, 0x42, 0xcd, 0x62, 0xbe, 0xc9],
  g850 = (area, code, basic) =>
    Uint8Array.of(0x47, 0x38, 0x35, 0x30, 1, 0, area & 0xff, area >> 8, code.length, 0, basic.length & 0xff, basic.length >> 8, ...code, ...basic),
  file = g850(0x20, pkgCode, lines);
let refused = "";
try {
  parsePackage(file.subarray(0, file.length - 1));
} catch (error) {
  refused = error.message;
}
check(".g850：切れたファイルは断る", refused, "length");
refused = "";
try {
  parsePackage(g850(0, [], []));
} catch (error) {
  refused = error.message;
}
check(".g850：区画も BASIC もないファイルは断る", refused, "empty");
check(".g850：実行の命令", [
  runCommand(parsePackage(file), 0x100),
  runCommand(parsePackage(g850(0x20, pkgCode, [])), 0x102),
  runCommand(parsePackage(g850(0x20, [], [])), 0x100),
], ["RUN", "CALL &H0102", null]);
check(".g850：読む", (({ areaSize, lines }) => ({ areaSize, lines }))(parsePackage(file)), { areaSize: 0x20, lines: 2 });
type("NEW\n10 PRINT 0\n");
mode("RUN");
type("MON\n");
type("USER00FF\n");
tap("BASIC");
check(".g850：入りきらなければ何も変えない", [core.loadPackage(parsePackage(g850(0x7600, [], lines))), layout()[0]], ["memory", 0x100]);
check(".g850：読み込む", core.loadPackage(parsePackage(file)), null);
input.clear();
type("RUN\n");
// 機械語の B は 0 行 0 桁（DE を決めずに呼ぶので）、そのあと BASIC が 42 を出す。
check(".g850：区画を広げ、機械語と BASIC が動く", [layout()[0], rows().slice(0, 4)], [0x120, ["BUN MODE", "RUN", "                     42.", ">"]]);
// ずらした前のプログラムが区画に残らない（ファイルで省いた終わりの 00h も書く）
check(".g850：区画の残りは 0", [...core.read(0x100 + pkgCode.length, 0x20 - pkgCode.length)].some(b => b), false);

if (failed) process.exit(1);
console.log("all ok");
