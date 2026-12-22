// ROM の見分け（docs/js/core.js の isG850Rom）を Node で確かめる。本物の ROM は使わず、大きさと印だけをまねる。
import assert from "node:assert/strict";
import { isG850Rom } from "../docs/js/core.js";

const pages = n => new Uint8Array(n * 0x4000);
/** PC-E500S・E650 の ROM のまね：384KB で、末尾の飛び先の印がある。 */
const e500 = pages(24);
e500[e500.length - 1] = e500[e500.length - 4] = 0x0f;
/** bytes の 100 バイト目から文字列 s（ASCII）を書いて返す。 */
function withText(bytes, s) {
  bytes.set(new TextEncoder().encode(s), 100);
  return bytes;
}

assert.equal(isG850Rom(pages(18)), true, "PC-G850・G850S の大きさ（18 頁）");
assert.equal(isG850Rom(pages(22)), true, "PC-G850V・G850VS の大きさ（22 頁）");
const headed = new Uint8Array(22 * 0x4000 + 64);
assert.equal(isG850Rom(headed), true, "先頭に 64 バイトの RAM 初期値");
assert.equal(isG850Rom(pages(24)), true, "24 頁でも、E500 の印がなければ通す");
assert.equal(isG850Rom(e500), false, "PC-E500 系の 384KB の ROM");
assert.equal(isG850Rom(pages(16)), false, "PC-G813・G815・E500（256KB）の大きさ（16 頁）");
assert.equal(isG850Rom(pages(8)), false, "PC-E220 の大きさ（8 頁）");
assert.equal(isG850Rom(new Uint8Array(18 * 0x4000 + 16)), false, "頁に足りない端数");
assert.equal(isG850Rom(withText(pages(18), "PC-G815")), false, "PC-G815 の型番を含む");
console.log("rom ok");
