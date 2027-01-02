// SPDX-License-Identifier: GPL-2.0-or-later
// エミュレーションコア（g850core.wasm）1台分。Windows 版の Core.cs にあたる。
import { tr } from "./lang.js";

/** CPU（Z80）のクロック。PC-G850 系は 8MHz、ほかは 4MHz（native/g850.cpp の init）。ROM なしの本体は PC-G850 系。 */
export const CpuHz = 8000000;
/** 液晶のバッファーのドット数：横 144、縦 48（PC-E200 系・G813・G815 は上の 32 行だけを使う）。 */
export const Width = 144,
  Height = 48;
/** 系統ごとの wasm の本体の種類（native/g850.cpp の Kind。G813 は E200 と同じく液晶を動かす）。 */
const Kinds = { G850: 0, E200: 1, G813: 1, G815: 2 };
/** .g850 に書く系統の番号（Windows 版の PocketLayout.Family と同じ）。 */
export const PackageFamilies = ["G850", "E200", "G813", "G815"];
/**
 * 系統の外観の系統（layout.js の setFamily の名前）。G813 は E200 の外観で出す。
 * @param {"G850" | "E200" | "G813" | "G815"} family romFamily() の系統。
 */
export const lookOf = family => (family === "G813" ? "E200" : family);

/**
 * ROM の系統（Windows 版の Core.FamilyOfRom）。16KB の頁を並べたもの（先頭に 64 バイトの RAM 初期値が付いていても
 * よい）で、PC-G815・G813 は ROM の中の型番、ほかは頁の数で分ける（16 枚以下は PC-E200 系、PC-G802 もここ）。
 * @param {Uint8Array} rom ROM のファイルの中身。
 * @returns {"G850" | "E200" | "G813" | "G815" | null} この系統の ROM でなければ null（PC-E500 系の ROM も）。
 */
export function romFamily(rom) {
  const extra = rom.length % 0x4000,
    banks = (rom.length - extra) / 0x4000;
  if ((extra !== 0 && extra !== 64) || banks < 1 || banks > 64 || isE500Rom(rom)) return null;
  if (contains(rom, "PC-G815")) return "G815";
  if (contains(rom, "PC-G813")) return "G813";
  return banks <= 16 ? "E200" : "G850";
}
/**
 * PC-E500 系の ROM か（Windows 版の Core.IsE500Rom）。256KB か 384KB（ヘッダー付きは 16 バイト多い）で、末尾が
 * SC62015 の 2 つの飛び先（0Fxxxxh）のもの。
 * @param {Uint8Array} rom
 */
export function isE500Rom(rom) {
  return [0x40000, 0x60000, 0x40010, 0x60010].includes(rom.length) && rom.at(-1) === 0x0f && rom.at(-4) === 0x0f;
}
/**
 * ROM に合う外観（Windows 版の Core.SuggestedAppearance。G813 は PC-E200 の外観で出す）。
 * @param {Uint8Array} rom romFamily() が null でない ROM。
 * @returns {string} layout.js の Appearances の名前。
 */
export function suggestedAppearance(rom) {
  switch (romFamily(rom)) {
    case "G815":
      return "PC-G815";
    case "G850":
      return "PC-G850V";
    case "G813":
      return "PC-E200";
  }
  return rom.length >> 14 > 8 ? "PC-G802" : contains(rom, "PC-E220") ? "PC-E220" : "PC-E200";
}
/**
 * ROM の BASIC の命令の表（Windows 版の BasicImage と同じ読み方：「\x03ABS」から、長さ・名前・番号が並び、
 * 頭文字の変わり目に 00h がある）。
 * @param {Uint8Array} rom
 * @returns {[string, number][]} 名前と番号。見つからなければ空。
 */
export function romKeywords(rom) {
  const list = [],
    seen = new Set();
  let i = find(rom, "\x03ABS");
  if (i < 0) return list;
  while (i < rom.length) {
    const n = rom[i];
    if (n === 0) {
      i++;
      continue;
    }
    if (n > 12 || i + n + 1 >= rom.length) break;
    const name = String.fromCharCode(...rom.subarray(i + 1, i + 1 + n));
    if (!/^[A-Z$#]+$/.test(name)) break;
    const code = rom[i + 1 + n];
    if (code && !seen.has(name)) list.push([name, code]);
    seen.add(name);
    i += n + 2;
  }
  return list;
}

/**
 * バイト列の中の文字列（ASCII）の位置。
 * @param {Uint8Array} bytes 探す先。
 * @param {string} s 探す文字列。
 * @returns {number} 見つからなければ -1。
 */
function find(bytes, s) {
  const first = s.charCodeAt(0);
  for (let i = bytes.indexOf(first); i >= 0 && i <= bytes.length - s.length; i = bytes.indexOf(first, i + 1)) {
    let j = 1;
    while (j < s.length && bytes[i + j] === s.charCodeAt(j)) j++;
    if (j === s.length) return i;
  }
  return -1;
}
/** @param {Uint8Array} bytes @param {string} s */
const contains = (bytes, s) => find(bytes, s) >= 0;

/**
 * エミュレーションコア（wasm の Machine）1台を包むクラス。g850_* 関数を呼び、wasm のメモリとの受け渡しをする。
 *
 * 使い終わったら {@link Core#dispose} で wasm 側の本体とバッファーを放す。
 * 本体を動かすのは {@link Core#run}（ふつうは keyboard.js の KeyInput.run を通す）。
 */
export class Core {
  /**
   * ROM を wasm のメモリへ写して本体を作り（電源を入れた状態）、液晶と音のバッファーを wasm 側に取る。
   * @param {object} mod createG850() で作ったモジュール
   * @param {Uint8Array} rom PC-G850 系・PC-E200 系・G813・G815 の ROM（romFamily が null でないもの）
   * @throws {Error} この系統の ROM でないとき、本体を作れないとき、wasm のメモリが取れないとき。
   */
  constructor(mod, rom) {
    this.mod = mod;
    const family = romFamily(rom);
    if (!family)
      throw new Error(
        isE500Rom(rom)
          ? tr(
              "これは PC-E500 シリーズの ROM のようです。PC-G850 系・PC-E200 系・PC-G813・PC-G815 の ROM を選んでください。",
              "This looks like a ROM of the PC-E500 series. Choose a ROM of the PC-G850 series, PC-E200 series, PC-G813 or PC-G815.",
            )
          : tr(
              "PC-G850 系・PC-E200 系・PC-G813・PC-G815 の ROM（16KB の頁を並べたもの）を選んでください。",
              "Choose a ROM of the PC-G850 series, PC-E200 series, PC-G813 or PC-G815 (16KB pages in order).",
            ),
      );
    /** 系統（G813 は外観では E200 の仲間：{@link Core#look}）。 */
    this.family = family;
    /** 外観の系統（layout.js の setFamily に渡す名前）。 */
    this.look = lookOf(family);
    /** CPU のクロック（Hz）と液晶の行の数（native/g850.cpp の init と同じ）。 */
    this.clockHz = family === "G850" ? CpuHz : 4000000;
    this.height = family === "G850" ? Height : 32;
    this.banks = rom.length >> 14;
    // PC-E220 は BASIC キーが G850 の TEXT の位置（ROM に「<CAL>」がある）で、G850 の √ の位置が yˣ。PC-E200・E220 の
    // = は L の上（SHIFT+L）。ROM でキーを押して確かめたこと（Windows 版の Core.BasicKey・EqualsOnL・PowerOnSqrt）。
    /** BASIC モード（RUN・PRO）に入るキーの名前（keyboard.js の Codes の名前）。 */
    this.basicKey = contains(rom, "<CAL>") ? "TEXT" : "BASIC";
    /** ^ を G850 の √ の位置のキーで打つか。 */
    this.powerOnSqrt = this.basicKey === "TEXT";
    /** = を SHIFT+L で打つか。 */
    this.equalsOnL = family === "E200" && this.banks <= 8;
    /** BASIC の命令の表（ROM から読む。読めなければ undefined で、tokenizer.js の PC-G850 の表を使う）。 */
    const keywords = family === "G850" ? [] : romKeywords(rom);
    this.keywords = keywords.length ? keywords : undefined;
    const romPtr = this.alloc(rom.length);
    mod.HEAPU8.set(rom, romPtr);
    this.handle = mod._g850_create(romPtr, rom.length, Kinds[family]);
    mod._free(romPtr);
    if (!this.handle) throw new Error(tr("エミュレータを初期化できません。", "Could not start the emulator."));
    this.buf = this.alloc(Width * Height);
    this.audioCap = 16384;
    this.audioBuf = this.alloc(this.audioCap * 2);
  }
  /**
   * wasm のメモリを n バイト取る。使い終わったら mod._free で返すこと。
   * @param {number} n バイト数。
   * @returns {number} wasm のメモリの番地（HEAPU8 の添え字）。
   * @throws {Error} 取れなかったとき（「メモリが足りません。」）。
   */
  alloc(n) {
    const ptr = this.mod._malloc(n);
    if (!ptr) throw new Error(tr("メモリが足りません。", "Out of memory."));
    return ptr;
  }
  /** wasm 側の本体とバッファーを放す。2 度目からは何もしない。放したあとは、ほかのメソッドを呼ばないこと。 */
  dispose() {
    if (!this.handle) return;
    this.mod._g850_destroy(this.handle);
    this.handle = 0;
    this.mod._free(this.buf);
    this.mod._free(this.audioBuf);
  }
  /**
   * cycles サイクル実行する。
   * 最後の命令の分だけ cycles より少し多く進むことがある（進んだ分は {@link Core#cycles} の差で分かる）。
   * @param {number} cycles 実行するサイクル数（整数に切り捨てる。0 以下なら何もしない）。
   */
  run(cycles) {
    this.mod._g850_run(this.handle, cycles | 0);
  }
  /**
   * 本体を作ってから実行したサイクル数（restore() のあとは、読み込んだ状態のサイクル数から数える）。
   * @returns {number}
   */
  get cycles() {
    return Number(this.mod._g850_cycles(this.handle));
  }
  /**
   * 本体のキーを押す・離す（キー入力の待ち行列を通さずに、すぐ）。
   * @param {number} code キーコード（keyboard.js の Codes。g800 のキー番号）。
   * @param {boolean} down true で押す、false で離す。
   */
  key(code, down) {
    this.mod._g850_key(this.handle, code, down ? 1 : 0);
  }
  /** 本体のキーをすべて離す。 */
  release() {
    this.mod._g850_release_keys(this.handle);
  }
  /** RESET ボタンを押したのと同じにする（CPU をリセットし、ROM の起動処理から動かす）。RAM は残る（ROM なしでは消す）。 */
  reset() {
    this.mod._g850_reset(this.handle);
  }
  /**
   * 表示シンボルの点灯ビット（native/g850.cpp の symbols_ の順：RUN・PRO・TEXT・CASL・STAT・2ndF・CAPS・カナ・小・M・
   * DE・G・RAD・CONST・PRINT・BUSY・BATT）。
   * @returns {number}
   */
  symbols() {
    return this.mod._g850_symbols(this.handle) >>> 0;
  }
  /**
   * wasm の関数で液晶の中身を buf に書かせ、out へ写す。使わない行（32 行の機種の下の 16 行）は 0 にする。
   * @param {(handle: number, ptr: number) => void} f g850_pixels などの関数。
   * @param {Uint8Array} out 書き込む先（Width×Height バイト）。
   * @returns {Uint8Array} out。
   */
  lcd(f, out) {
    f(this.handle, this.buf);
    const used = Width * this.height;
    out.set(this.mod.HEAPU8.subarray(this.buf, this.buf + used));
    out.fill(0, used);
    return out;
  }
  /**
   * 144×48 ドット（1 なら点灯）。
   * @param {Uint8Array} [out] 書き込む先（Width×Height バイト、左上から横に並ぶ）。省けば新しく作る。
   * @returns {Uint8Array} out。
   */
  pixels(out = new Uint8Array(Width * Height)) {
    return this.lcd(this.mod._g850_pixels, out);
  }
  /**
   * 前に呼んでから点いていた時間の割合（0〜255）。点滅で出す灰色もこの濃さになる。
   * @param {Uint8Array} [out] 書き込む先（Width×Height バイト）。省けば新しく作る。
   * @returns {Uint8Array} out。
   */
  duty(out = new Uint8Array(Width * Height)) {
    return this.lcd(this.mod._g850_pixels_duty, out);
  }
  /**
   * 前に呼んでから、液晶の走査で行が選ばれたときに点いていた割合（0〜255）。実機に近い残像（afterimage.js）に使う。
   * @param {Uint8Array} [out] 書き込む先（Width×Height バイト）。省けば新しく作る。
   * @returns {Uint8Array} out。
   */
  scan(out = new Uint8Array(Width * Height)) {
    return this.lcd(this.mod._g850_pixels_scan, out);
  }
  /**
   * 作られた音（48kHz、16 ビット）をすべて取り出す。取り出した分はコアから消える。
   * @returns {Int16Array} 波形（溜まっていなければ長さ 0）。
   */
  audio() {
    const parts = [];
    let total = 0;
    for (;;) {
      const count = this.mod._g850_audio(this.handle, this.audioBuf, this.audioCap);
      if (count <= 0) break;
      const first = this.audioBuf >> 1;
      parts.push(this.mod.HEAP16.slice(first, first + count));
      total += count;
      if (count < this.audioCap) break;
    }
    if (parts.length === 1) return parts[0];
    const all = new Int16Array(total);
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  }
  /**
   * いまの頁の割り当てでメモリを length バイト読む（I/O には触れない）。
   * @param {number} address 読み始める番地（0〜FFFFh）。
   * @param {number} length バイト数（address + length が 10000h 以下）。
   * @returns {Uint8Array} 読んだバイト列。
   * @throws {Error} 範囲が正しくないとき（「アドレスが範囲外です。」）。
   */
  dump(address, length) {
    const ptr = this.alloc(Math.max(1, length));
    try {
      if (!this.mod._g850_dump(this.handle, address, ptr, length))
        throw new Error(tr("アドレスが範囲外です。", "The address is out of range."));
      return this.mod.HEAPU8.slice(ptr, ptr + length);
    } finally {
      this.mod._free(ptr);
    }
  }
  /**
   * RAM（0000h〜7FFFh）に data を書く。範囲が RAM を出るなら何も書かない。data が空なら何もしない。
   * @param {number} address 書き始める番地。
   * @param {Uint8Array} data 書くバイト列。
   * @throws {Error} 範囲が RAM を出るとき。
   */
  write(address, data) {
    if (data.length === 0) return;
    const ptr = this.alloc(data.length);
    try {
      this.mod.HEAPU8.set(data, ptr);
      if (!this.mod._g850_write(this.handle, address, ptr, data.length))
        throw new Error(
          tr(
            `${hex4(address)}-${hex4(address + data.length - 1)} は RAM（0000-7FFF）の外を含むため書き込めません。`,
            `Cannot write to ${hex4(address)}-${hex4(address + data.length - 1)}: it reaches outside RAM (0000-7FFF).`,
          ),
        );
    } finally {
      this.mod._free(ptr);
    }
  }
  /**
   * 状態をバイト列にする（CPU・ポート・液晶・RAM）。
   * @returns {Uint8Array | null} 状態のデータ（g850_state_size バイト）。取り出せなければ null。
   */
  snapshot() {
    const size = this.mod._g850_state_size(this.handle),
      ptr = this.alloc(size);
    try {
      return this.mod._g850_save(this.handle, ptr, size) ? this.mod.HEAPU8.slice(ptr, ptr + size) : null;
    } finally {
      this.mod._free(ptr);
    }
  }
  /**
   * snapshot() で作った状態を読み込む。不正なデータや別の ROM の状態は何も変えない。
   * @param {Uint8Array} data 状態のデータ。
   * @returns {boolean} 読み込めたら true。読み込めなかったら false（本体はそのまま）。
   */
  restore(data) {
    const ptr = this.alloc(data.length);
    try {
      this.mod.HEAPU8.set(data, ptr);
      return this.mod._g850_load(this.handle, ptr, data.length) !== 0;
    } finally {
      this.mod._free(ptr);
    }
  }
}

/**
 * 番地を 16 進 4 桁の文字列にする（大文字、0 埋め）。
 * @param {number} v 数。
 * @returns {string} たとえば 0x100 なら "0100"。
 */
export function hex4(v) {
  return (v >>> 0).toString(16).toUpperCase().padStart(4, "0");
}
