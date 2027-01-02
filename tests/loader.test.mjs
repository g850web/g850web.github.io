// プログラムの読み込み（docs/js/loader.js・basicfile.js）と、共有の URL（share.js）を Node で確かめる。内蔵の本体で動かし、
// ROM のファイルを渡せば、ROM でも同じことを確かめる。
//   node tests/loader.test.mjs [ROM のファイル]
import { readFileSync } from "node:fs";
import createG850 from "../docs/g850core.js";
import { areaSize, listText, programBytes, sourceImage, SourceError } from "../docs/js/basicfile.js";
import { BuiltinCore } from "../docs/js/builtin/machine.js";
import { parseHex } from "../docs/js/builtin/monitor.js";
import { Core, CpuHz } from "../docs/js/core.js";
import { KeyInput, Codes } from "../docs/js/keyboard.js";
import { binAddress, intelHex, kindOf, planLoad, reserveArea } from "../docs/js/loader.js";
import { makePackage, parsePackage } from "../docs/js/package.js";
import { typeCommand } from "../docs/js/romload.js";
import { packProgram, shareUrl, unpackProgram } from "../docs/js/share.js";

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
const bytes = text => new TextEncoder().encode(text);

// ---- 種類と番地 ----------------------------------------------------------------------------------
check(
  [
    kindOf("A.G850", new Uint8Array(4)),
    kindOf("x", bytes("G850\x01")),
    kindOf("A.IHX", bytes("")),
    kindOf("A.BIN", bytes("10 PRINT")),
    kindOf("A.TXT", new Uint8Array([0, 1])),
    kindOf("GAME", bytes("10 PRINT 1\r\n")),
    kindOf("GAME", bytes(":0401000041424344EA\r\n")),
    kindOf("GAME", Uint8Array.of(0x3e, 0x41, 0xc9)),
  ],
  ["g850", "g850", "hex", "bin", "bas", "bas", "hex", "bin"],
  "種類：拡張子、なければ中身",
);
check([binAddress("7000.BIN", null), binAddress("GAME.BIN", null), binAddress("7000.BIN", 0x200)], [0x7000, 0x100, 0x200], "BIN を置く番地");

// ---- テキストの BASIC ----------------------------------------------------------------------------
const source = '\uFEFF20 PRINT "ｱｲｳ";A\r\nREM 番号のない行\r\n10 FOR I=1TO 3:NEXT I\n30 IF A THEN 10 ELSE 20\n10 A=1\n\x1aゴミ';
const made = sourceImage(source);
check([made.lines, made.unnumbered], [3, 1], "行の数（同じ番号はあとの行）と、番号のない行");
const listed = listText(made.basic);
check(listed.text.split("\r\n"), ["10 A=1", '20 PRINT "ｱｲｳ";A', "30 IF A THEN 10 ELSE 20", ""], "LIST の形に戻す");
check([...sourceImage(listed.text).basic], [...made.basic], "戻したテキストを読み直すと同じ");
check(made.basic.slice(0, 7), Uint8Array.of(0, 10, 4, 0x41, 0x3d, 0x31, 0x0d).slice(0, 7), "行の形（番号、長さ、中身、0Dh）");
let caught = null;
try {
  sourceImage("10 PRINT ★");
} catch (e) {
  caught = e instanceof SourceError ? e.cause : e;
}
check(caught, { line: 1, character: "★" }, "本体にない文字は断る");
caught = null;
try {
  planLoad("A.BAS", bytes("<html>\n<body>\n10 x\n</body>"));
} catch (e) {
  caught = e.message.includes("BASIC");
}
check(caught, true, "番号のない行のほうが多いファイルは断る");

// ---- HEX・.g850・共有の URL ----------------------------------------------------------------------
const code = Uint8Array.from({ length: 40 }, (_, i) => i * 3);
check(parseHex(intelHex(0x7000, code)), [{ at: 0x7000, data: [...code.slice(0, 16)] }, { at: 0x7010, data: [...code.slice(16, 32)] }, { at: 0x7020, data: [...code.slice(32)] }], "インテル HEX を書いて読む");
const area = new Uint8Array(0x30);
area.set([1, 2, 3]);
const pkg = parsePackage(makePackage(area, made.basic));
check([pkg.areaSize, [...pkg.area.slice(0, 4)], pkg.lines, [...pkg.basic]], [0x30, [1, 2, 3, 0], 3, [...made.basic]], ".g850 を作って読む");
check(makePackage(area, new Uint8Array(0)).length, 12 + 3, ".g850 は区画の終わりの 00h を省く");
const e200File = makePackage(area, new Uint8Array(0), 1);
check(planLoad("E.G850", e200File, { core: { family: "E200" } }).call, 0x100, ".g850 は同じ系統の本体なら読める");
caught = false;
try {
  planLoad("E.G850", e200File);
} catch {
  caught = true;
}
check(caught, true, ".g850 は系統の違う本体（PC-G850 系）では断る");
check([planLoad("Z.G850", makePackage(new Uint8Array(0x10), new Uint8Array(0))).call, planLoad("A.G850", makePackage(area, new Uint8Array(0))).call], [null, 0x100], ".g850 の呼ぶ番地（区画が 00h だけなら呼ばない）");
check([...(await unpackProgram(await packProgram(code)))], [...code], "z= に詰めて戻す");
const shared = new URL(await shareUrl("https://g850web.github.io/x?y#z", { name: "7000.BIN", bytes: code, url: "a/7000.bin", options: { run: false, at: 0x7000, call: 0x7002 } }, { view: "game", reserve: 0x100 }));
check([...shared.searchParams], [["bin", "a/7000.bin"], ["at", "7000"], ["call", "7002"], ["run", "0"], ["reserve", "100"], ["view", "game"]], "共有の URL の問い合わせ");
check(new URL(await shareUrl("https://g850web.github.io/", { name: "G.HEX", bytes: code, url: "https://e/G.HEX" })).searchParams.get("file"), "https://e/G.HEX", "HEX などは file=");

// ---- 本体で読み込む ------------------------------------------------------------------------------
const mod = await createG850(),
  rom = process.argv[2] ? new Uint8Array(readFileSync(process.argv[2])) : null;
for (const kind of rom ? ["builtin", "rom"] : ["builtin"]) {
  const core = kind === "rom" ? new Core(mod, rom) : new BuiltinCore(mod),
    input = new KeyInput(() => core),
    sec = s => input.run(Math.round(CpuHz * s)),
    idle = () => {
      while (!input.idle) sec(0.05);
      sec(0.5);
    };
  /** 終わるまで動かす。 @param {Promise<any>} job */
  const drive = async job => {
    let result,
      done = false;
    job.then(r => ((result = r), (done = true)));
    for (let i = 0; !done && i < 600; i++) {
      sec(0.05);
      await null;
    }
    idle();
    return result;
  };
  sec(2); // ROM なら「MEMORY CLEAR O.K.?」を聞いているところ（それも読み込みで抜ける）
  const peek = at => core.dump(at, 1)[0];

  // 待っているものは、待ち行列を捨てる（リセットなど）と false で終わる（終わらないと次の読み込みを受けない）。
  const waiting = input.when(() => false, 3);
  input.clear();
  check(await waiting, false, `${kind}: clear() で待ちが終わる`);

  // BASIC：区画を広げてから読み込み、RUN で 0100h に書く。
  const basic = "10 POKE &H100,42\n20 POKE &H101,PEEK &H100+1\n";
  check(await drive(reserveArea(input, 0x10)), null, `${kind}: 区画を広げる`);
  check(areaSize(core) >= 0x10, true, `${kind}: 広げた区画の大きさ`);
  check(core.dump(0x7ffe, 2)[1] * 256 + core.dump(0x7ffe, 2)[0] >= 0x110, true, `${kind}: 区画の終わり`);
  check(await drive(planLoad("T.BAS", bytes(basic)).load(input)), null, `${kind}: テキストの BAS を読み込む`);
  check([peek(0x100), peek(0x101)], [42, 43], `${kind}: RUN した`);
  check([...programBytes(core)], [...sourceImage(basic).basic], `${kind}: RAM のプログラム`);
  core.write(0x100, Uint8Array.of(0, 0));
  check(await drive(typeCommand(input, "RUN")), null, `${kind}: もう一度 RUN を打つ`);
  check(peek(0x101), 43, `${kind}: もう一度実行した`);

  // BIN：置いて呼ぶ（LD A,99 / LD (010Ah),A / RET。010Ah は広げた区画の中）。
  const bin = Uint8Array.of(0x3e, 99, 0x32, 0x0a, 0x01, 0xc9);
  check(await drive(planLoad("0100.BIN", bin).load(input)), null, `${kind}: BIN を読み込んで呼ぶ`);
  check(peek(0x10a), 99, `${kind}: BIN が動いた`);
  core.write(0x10a, Uint8Array.of(0));
  check(await drive(typeCommand(input, "CALL &H0100")), null, `${kind}: CALL を打つ`);
  check(peek(0x10a), 99, `${kind}: CALL で動いた`);

  // .g850（RAM の BASIC と、いまより大きい区画）を作って読み直す。区画を先に広げてから BASIC を書く。
  const area = new Uint8Array(0x80);
  area.set(core.dump(0x100, 0x10));
  area[0x7f] = 0x5a;
  const saved = makePackage(area, programBytes(core));
  check(await drive(planLoad("T.BAS", bytes("10 END\n")).load(input)), null, `${kind}: 別のプログラムに替える`);
  check(await drive(planLoad("S.G850", saved, { run: false }).load(input)), null, `${kind}: .g850 を読み込む（実行しない）`);
  check([...programBytes(core)], [...sourceImage(basic).basic], `${kind}: .g850 の BASIC が戻る`);
  check(areaSize(core) >= 0x80 && peek(0x17f), 0x5a, `${kind}: .g850 で区画を広げて書く`);
}

console.log(failures ? `${failures} failed` : "loader ok");
process.exit(failures ? 1 : 0);
