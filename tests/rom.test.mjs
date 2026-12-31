// ROM の見分け（docs/js/core.js の romFamily・suggestedAppearance・romKeywords）と、ROM の命令の表での中間コード
// （docs/js/builtin/tokenizer.js）を Node で確かめる。本物の ROM は使わず、大きさと印だけをまねる。
import assert from "node:assert/strict";
import { romFamily, romKeywords, suggestedAppearance } from "../docs/js/core.js";
import { listText, sourceImage } from "../docs/js/basicfile.js";

const pages = n => new Uint8Array(n * 0x4000);
/** PC-E500S・E650 の ROM のまね：384KB で、末尾の飛び先の印がある。 */
const e500 = pages(24);
e500[e500.length - 1] = e500[e500.length - 4] = 0x0f;
/** bytes の at バイト目から文字列 s（1 文字 1 バイト）を書いて返す。 */
function withText(bytes, s, at = 100) {
  bytes.set(Uint8Array.from(s, c => c.charCodeAt(0)), at);
  return bytes;
}

assert.equal(romFamily(pages(18)), "G850", "PC-G850・G850S の大きさ（18 頁）");
assert.equal(romFamily(pages(22)), "G850", "PC-G850V・G850VS の大きさ（22 頁）");
assert.equal(romFamily(new Uint8Array(22 * 0x4000 + 64)), "G850", "先頭に 64 バイトの RAM 初期値");
assert.equal(romFamily(pages(24)), "G850", "24 頁でも、E500 の印がなければ通す");
assert.equal(romFamily(e500), null, "PC-E500 系の 384KB の ROM");
const e500small = pages(16);
e500small[e500small.length - 1] = e500small[e500small.length - 4] = 0x0f;
assert.equal(romFamily(e500small), null, "PC-E500 系の 256KB の ROM");
assert.equal(romFamily(pages(16)), "E200", "型番のない 16 頁（PC-G802）");
assert.equal(romFamily(new Uint8Array(5 * 0x4000 + 64)), "E200", "PC-E200 の大きさ（5 頁と RAM 初期値）");
assert.equal(romFamily(withText(pages(16), "PC-G815")), "G815", "PC-G815 の型番");
assert.equal(romFamily(withText(pages(16), "PC-G813")), "G813", "PC-G813 の型番");
assert.equal(romFamily(new Uint8Array(18 * 0x4000 + 16)), null, "頁に足りない端数");
assert.equal(romFamily(pages(65)), null, "頁が多すぎる");
assert.equal(romFamily(new Uint8Array(0)), null, "空");

assert.equal(suggestedAppearance(pages(22)), "PC-G850V");
assert.equal(suggestedAppearance(withText(pages(16), "PC-G815")), "PC-G815");
assert.equal(suggestedAppearance(withText(pages(16), "PC-G813")), "PC-E200", "G813 は E200 の外観");
assert.equal(suggestedAppearance(pages(16)), "PC-G802");
assert.equal(suggestedAppearance(withText(pages(8), "PC-E220")), "PC-E220");
assert.equal(suggestedAppearance(pages(8)), "PC-E200");

// 命令の表：長さ・名前・番号、頭文字の変わり目に 00h。表のあとの名前でないものでやめる。
const table = "\x03ABS\x99\x03ATN\x9a\x00\x05CLOAD\xb7\x05CSAVE\xb8\x00\x05PRINT\x97\x00\x04GOTO\x92\x02\x01\x02";
const rom = withText(pages(8), table, 200);
const words = romKeywords(rom);
assert.deepEqual(words.map(w => w[0]), ["ABS", "ATN", "CLOAD", "CSAVE", "PRINT", "GOTO"]);
assert.deepEqual(romKeywords(pages(8)), [], "表がない");

// ROM の表にある命令（CSAVE）は中間コードに、PC-G850 の表だけの命令は文字のままになる。
const { basic } = sourceImage("10 CSAVE\n20 PRINT ABS 1\n", words);
assert.deepEqual([...basic.subarray(3, 6)], [0xfe, 0xb8, 0x0d], "CSAVE は ROM の表の番号");
assert.equal(listText(basic, words).text, "10 CSAVE\r\n20 PRINT ABS 1\r\n");
assert.notDeepEqual([...sourceImage("10 CSAVE\n").basic.subarray(3, 5)], [0xfe, 0xb8], "PC-G850 の表に CSAVE はない");
console.log("rom ok");
