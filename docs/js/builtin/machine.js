// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体：ROM を使わずに PC-G850 の働きをまねる Core。
//
// 画面、キー、BASIC の働きは JavaScript で書いてあり、CPU（wasm のコア）を動かすのは、機械語のプログラムと、
// 時間を過ごすだけの短い並び（image.js の Stub）だけ。プログラムが ROM の入口を呼ぶと、CPU はそこで止まり
// （image.js の Trap と rom.js の入口）、ここで働きをまねてから、呼んだところへ戻す。
//
// JavaScript の働きは「枠」（frames）に積む。どれもジェネレーターで、次のものを yield する：
//   数            そのサイクル数だけ、CPU に時間を過ごさせる
//   Tick          キーを見る間隔（TickCycles）だけ待つ（キーを待つときなど）
//   {call: 番地}  機械語を呼び、戻るまで待つ
//   PowerOff      電源を切り、入るまで待つ
import { Core } from "../core.js";
import { Basic } from "./basic.js";
import { Carry, Mode, PowerOff, R, Tick, TickCycles, Zero } from "./cpu.js";
import { PageSize, Stub, Trap, WaitEnd, InterruptAt, buildImage, trapAddresses } from "./image.js";
import { Keys } from "./keys.js";
import { UserStart, hex4 } from "./monitor.js";
import { Rom } from "./rom.js";
import { TextScreen } from "./screen.js";
import { System } from "./system.js";

/** 時間の遅れをためておく長さ（サイクル）。これより遅れた分は取り戻さない。 */
const MostLate = 6000;
/** 積める枠の数（機械語から戻らないプログラムで、増え続けないようにする）。 */
const MostFrames = 24;
/** 時間が進まないまま続けられる手順の数（ROM の番地へ飛び続けるプログラムで、ページを止めないようにする）。 */
const MostStill = 1000;
/** 状態の終わりに付ける、JavaScript の側の状態の印と、その形の版。 */
const StateMark = "G8JS",
  StateVersion = 1;

/** ROM を使わない本体。使い方は {@link Core} と同じ。 */
export class BuiltinCore extends Core {
  /** @param {object} mod createG850() で作ったモジュール。 */
  constructor(mod) {
    const image = buildImage();
    super(mod, image);
    this.builtin = true;
    this.image = image;
    const list = trapAddresses(),
      ptr = this.alloc(list.byteLength);
    mod.HEAPU8.set(new Uint8Array(list.buffer), ptr);
    mod._g850_debug_breakpoints(this.handle, ptr, list.length);
    mod._free(ptr);
    this.ramAt = mod._g850_view(this.handle, 0);
    this.vramAt = mod._g850_view(this.handle, 1);
    this.keyAt = this.alloc(12);
    this.heap = mod.HEAPU8;
    this.frames = [];
    this.screen = new TextScreen(this);
    this.keys = new Keys(this);
    this.system = new System(this);
    this.rom = new Rom(this);
    this.basic = new Basic(this);
  }
  /** @override */
  dispose() {
    if (this.handle) this.mod._free(this.keyAt);
    super.dispose();
  }

  // ---- メモリ、ポート、レジスタ ----------------------------------------------------------------
  /** 1 バイト読む（いまの頁の割り当てで。I/O の働きはない）。 @param {number} a @returns {number} */
  r8(a) {
    a &= 0xffff;
    if (a < 0x8000) return this.heap[this.ramAt + a];
    if (a < 0xc000) return this.image[a - 0x8000];
    return this.image[this.reg(R.Bank) * PageSize + a - 0xc000] ?? 0xff;
  }
  /** 2 バイト読む（下の桁が先）。 @param {number} a @returns {number} */
  r16(a) {
    return this.r8(a) | (this.r8(a + 1) << 8);
  }
  /** 1 バイト書く（RAM でなければ何もしない）。 @param {number} a @param {number} v */
  w8(a, v) {
    a &= 0xffff;
    if (a < 0x8000) this.heap[this.ramAt + a] = v;
  }
  /** 2 バイト書く（下の桁が先）。 @param {number} a @param {number} v */
  w16(a, v) {
    this.w8(a, v);
    this.w8(a + 1, v >> 8);
  }
  /** n バイト読む。 @param {number} a @param {number} n @returns {Uint8Array} */
  read(a, n) {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = this.r8(a + i);
    return out;
  }
  /** バイトの並びを書く。 @param {number} a @param {ArrayLike<number>} data */
  store(a, data) {
    for (let i = 0; i < data.length; i++) this.w8(a + i, data[i]);
  }
  /** ポートを読む（CPU の IN と同じ）。 @param {number} port @returns {number} */
  portRead(port) {
    return this.mod._g850_io_in(this.handle, port);
  }
  /** ポートに書く（CPU の OUT と同じ）。 @param {number} port @param {number} value */
  portWrite(port, value) {
    this.mod._g850_io_out(this.handle, port, value);
  }
  /** キーの行列 10 バイトと、BREAK（ON）・SHIFT。 @returns {Uint8Array} */
  keyState() {
    this.mod._g850_key_state(this.handle, this.keyAt);
    this.heap = this.mod.HEAPU8;
    return this.heap.subarray(this.keyAt, this.keyAt + 12);
  }
  /** レジスタを読む。 @param {number} id R の番号。 @returns {number} */
  reg(id) {
    return this.mod._g850_reg(this.handle, id) >>> 0;
  }
  /** レジスタに書く。 @param {number} id R の番号。 @param {number} v */
  set(id, v) {
    this.mod._g850_set_reg(this.handle, id, v);
  }
  /** SP に 2 バイト積む。 @param {number} v */
  push(v) {
    const sp = (this.reg(R.SP) - 2) & 0xffff;
    this.set(R.SP, sp);
    this.w16(sp, v);
  }
  /** 電源が切れているか。 */
  get off() {
    return (this.mod._g850_status(this.handle) & 1) !== 0;
  }

  // ---- 実行 ------------------------------------------------------------------------------------
  /**
   * CPU を cycles サイクルまで動かす。Trap に来たら、そこで止まる。
   * @param {number} cycles
   */
  go(cycles) {
    this.mod._g850_debug_run(this.handle, Math.max(1, Math.min(cycles, 1000000)) | 0, 0, -1);
    this.heap = this.mod.HEAPU8;
  }
  /** @override */
  run(cycles) {
    this.heap = this.mod.HEAPU8;
    let now = this.cycles,
      still = 0;
    const end = now + (cycles | 0);
    while (now < end) {
      const before = now;
      this.step(end - now);
      now = this.cycles;
      still = now === before ? still + 1 : 0;
      if (still > MostStill) this.restart();
    }
  }
  /**
   * 次に何かが起きるまで（長くて left サイクル）進める。
   * @param {number} left
   */
  step(left) {
    if (this.off) {
      this.go(left);
      return;
    }
    const p = this.reg(R.PC);
    if (p < 0x8000) this.go(left);
    else if (p >= Stub.Work && p < WaitEnd) this.stepFrame(left);
    else if (p === Stub.Return || (p >= InterruptAt && p < InterruptAt + 8)) this.go(Math.min(left, 40));
    else this.trap(p);
  }
  /** 一番上の枠を進める。 @param {number} left */
  stepFrame(left) {
    const frame = this.frames.at(-1);
    if (!frame) {
      this.enter("main", this.basic.main());
      return;
    }
    if (frame.calling) {
      // 呼んだ機械語から戻らないまま、Stub の番地へ飛んできた（CALL &H8004 など）。続けるとスタックが減っていく
      this.restart();
      return;
    }
    const now = this.cycles;
    if (frame.until > now) this.go(Math.min(left, frame.until - now));
    else this.advance(frame);
  }
  /**
   * 枠を積んで、動かし始める。
   * @param {string} kind 枠の種類（"main"、"rom" など。状態の保存で見分ける）。
   * @param {Iterator | null} work 働き（なければ、until まで時間を過ごすだけ）。
   * @param {object} [more] 枠に覚えておくもの。done は、終わったときに呼ぶ関数。
   */
  enter(kind, work, more = {}) {
    if (this.frames.length >= MostFrames) this.frames.splice(1, 1);
    const frame = { kind, work, until: this.cycles, calling: false, stack: 0, ...more };
    this.frames.push(frame);
    this.set(R.PC, Stub.Work);
    if (work) this.advance(frame);
  }
  /**
   * 枠の働きを、次に待つところまで進める。
   * @param {object} frame 一番上の枠。
   * @param {unknown} [value] yield の値として渡すもの。
   */
  advance(frame, value) {
    this.keys.scan();
    const { done, value: wait } = frame.work ? frame.work.next(value) : { done: true };
    if (this.frames.at(-1) !== frame) return; // 働きの中で、初めからやり直した
    if (done) {
      this.frames.pop();
      frame.done?.(wait);
      return;
    }
    if (typeof wait === "number") {
      frame.until = Math.max(frame.until, this.cycles - MostLate) + wait;
      this.set(R.PC, Stub.Work);
    } else if (wait === Tick) {
      frame.until = this.cycles + TickCycles;
      this.set(R.PC, Stub.Wait);
    } else if (wait === PowerOff) {
      this.set(R.PC, Stub.Work);
      this.mod._g850_power_off(this.handle);
    } else {
      frame.calling = true;
      frame.stack = this.reg(R.SP);
      this.push(Trap.Returned);
      this.set(R.PC, wait.call);
    }
  }
  /** JavaScript から呼んだ機械語が戻った。 */
  returned() {
    const stack = this.reg(R.SP);
    let at = this.frames.findLastIndex(f => f.calling && f.stack === stack);
    if (at < 0) at = this.frames.findLastIndex(f => f.calling);
    if (at < 0) {
      this.restart();
      return;
    }
    this.frames.length = at + 1;
    const frame = this.frames[at];
    frame.calling = false;
    frame.until = this.cycles;
    this.set(R.SP, frame.stack);
    this.advance(frame);
  }
  /** 枠をすべて捨て、BASIC のプロンプトから始める（まねていない ROM の番地が呼ばれたときなど）。 */
  restart() {
    this.frames = [];
    this.system.resetStack();
    this.enter("main", this.basic.main());
  }
  /**
   * ROM の入口に来た。
   * @param {number} p 番地。
   */
  trap(p) {
    if (p === Trap.Returned) this.returned();
    else if (p === Trap.Reset) this.boot();
    else if (p === Trap.RunMode) this.restart();
    else if (!this.rom.enter(p)) this.restart();
  }
  /** 電源を入れた・RESET：RAM を調べ、BASIC を始める。 */
  boot() {
    this.frames = [];
    this.keys.reset();
    this.system.boot();
    this.enter("main", this.basic.main());
  }
  /**
   * 機械語を読み込む：足りなければ機械語の区画を広げ（モニタの USER）、置いてモニタに入る。run があれば、そこを呼ぶ
   * （モニタの G）。動いていた BASIC のプログラムは止める。画面には、モニタで打ったときと同じ形で出す。
   * @param {{at: number, data: ArrayLike<number>}[]} parts 番地とバイトの並び。
   * @param {number | null} run 呼ぶ番地（呼ばなければ null）。
   * @returns {"off" | "empty" | "range" | "memory" | null} 置けなかった理由（電源が切れている、中身がない、区画
   *   （0100h〜7FFFh）の外、入りきらない）。置けたら null。
   */
  load(parts, run) {
    const { basic } = this,
      { monitor } = basic,
      used = parts.filter(p => p.data.length);
    if (this.off) return "off";
    if (!used.length) return "empty";
    const low = Math.min(...used.map(p => p.at)),
      high = Math.max(...used.map(p => p.at + p.data.length - 1));
    if (low < UserStart || high > 0x7fff) return "range";
    if ((monitor.userEnd ?? 0) < high && !monitor.reserve(high)) return "memory";
    for (const p of used) this.store(p.at, p.data);
    basic.forgetPlaces();
    basic.mode = Mode.Mon;
    monitor.open();
    this.frames = [];
    this.keys.flush();
    this.system.resetStack();
    this.enter("main", basic.main(run === null ? ["USER"] : ["USER", `G${hex4(run)}`]));
    return null;
  }
  /**
   * .g850 を読み込む（package.js の parsePackage() の結果）：BASIC の行があれば今のプログラムと替え、機械語の区画が
   * 保存したときの大きさに足りなければ広げ（モニタの USER と同じ）、区画を 0100h から全部書いて、BASIC の RUN モードに
   * 戻る。実行はしない（呼ぶ側が RUN や CALL を打つ）。足りなければ何も変えない。
   * @param {{areaSize: number, area: Uint8Array, basic: Uint8Array}} pkg
   * @returns {"off" | "memory" | null} 置けなかった理由（電源が切れている、入りきらない）。置けたら null。
   */
  loadPackage(pkg) {
    const { basic } = this,
      { monitor, program } = basic;
    if (this.off) return "off";
    const need = UserStart + pkg.areaSize - 1,
      grow = Math.max(0, need - (monitor.userEnd ?? UserStart - 1)),
      longer = pkg.basic.length ? pkg.basic.length - (program.end - program.first) : 0;
    if (grow + longer > program.free) return "memory";
    if (pkg.basic.length) program.replace(pkg.basic);
    if (grow && !monitor.reserve(need)) return "memory";
    this.store(UserStart, pkg.area); // ずらした前のプログラムを区画に残さない
    basic.forgetPlaces();
    basic.view.current = null;
    basic.mode = Mode.Run;
    this.frames = [];
    this.keys.flush();
    this.system.resetStack();
    this.enter("main", basic.main());
    return null;
  }
  /**
   * 機械語の区画を、0100h から size バイトより小さければ広げる（モニタの USER と同じ。小さくはしない）。
   * @param {number} size 区画の大きさ（バイト）。
   * @returns {"off" | "memory" | null} 広げられなかった理由。足りていたか、広げたら null。
   */
  reserve(size) {
    const { monitor } = this.basic,
      end = UserStart + size - 1;
    if (this.off) return "off";
    if ((monitor.userEnd ?? UserStart - 1) >= end) return null;
    return monitor.reserve(end) ? null : "memory";
  }
  /**
   * ROM の入口の結果をレジスタに置いて、呼んだところへ戻る。
   * @param {{a?: number, bc?: number, de?: number, hl?: number, carry?: boolean, zero?: boolean}} [out]
   *   変えるレジスタ（ないものはそのまま）。
   */
  returnCall(out = {}) {
    if (out.a !== undefined) this.set(R.A, out.a & 0xff);
    if (out.bc !== undefined) this.set(R.BC, out.bc & 0xffff);
    if (out.de !== undefined) this.set(R.DE, out.de & 0xffff);
    if (out.hl !== undefined) this.set(R.HL, out.hl & 0xffff);
    if (out.carry !== undefined || out.zero !== undefined) {
      let f = this.reg(R.F);
      if (out.carry !== undefined) f = out.carry ? f | Carry : f & ~Carry;
      if (out.zero !== undefined) f = out.zero ? f | Zero : f & ~Zero;
      this.set(R.F, f);
    }
    this.set(R.PC, Stub.Return);
  }

  // ---- 状態 ------------------------------------------------------------------------------------
  /** @override ROM なしのリセットは、聞かずに RAM も消す（RAM が空なので、起動の boot() が作り直す）。 */
  reset() {
    this.heap.fill(0, this.ramAt, this.ramAt + 0x8000);
    super.reset();
    this.frames = [];
  }
  /** @override 状態の後ろに、JavaScript の側の状態を付ける。 */
  snapshot() {
    const state = super.snapshot();
    if (!state) return null;
    const text = new TextEncoder().encode(
        JSON.stringify({
          version: StateVersion,
          text: [...this.screen.text],
          keys: this.keys.state(),
          basic: this.basic.state(),
          // ROM の入口で待っている（キー待ちなど）なら、その番地。戻すとき、入口から入り直す
          entry: this.frames.at(-1)?.entry ?? null,
        }),
      ),
      all = new Uint8Array(state.length + text.length + 8);
    all.set(state);
    all.set(text, state.length);
    new DataView(all.buffer).setUint32(all.length - 8, text.length, true);
    all.set(new TextEncoder().encode(StateMark), all.length - 4);
    return all;
  }
  /** @override */
  restore(data) {
    if (data.length < 8) return false;
    const mark = new TextDecoder().decode(data.slice(-4));
    if (mark !== StateMark) return false;
    const length = new DataView(data.buffer, data.byteOffset).getUint32(data.length - 8, true),
      start = data.length - 8 - length;
    if (start < 0) return false;
    let state;
    try {
      state = JSON.parse(new TextDecoder().decode(data.subarray(start, start + length)));
    } catch {
      return false;
    }
    // 欠けたものは、本体を変える前に断る（途中まで戻して止まらないように）
    if (state?.version !== StateVersion || !Array.isArray(state.text) || !state.keys || !state.basic?.vars) return false;
    if (!super.restore(data.slice(0, start))) return false;
    this.heap = this.mod.HEAPU8;
    this.screen.text.set(state.text);
    this.keys.restore(state.keys);
    this.basic.restore(state.basic);
    // 働きの途中は保存できないので、BASIC のプロンプトから続ける（電源が切れていれば ON で入る）。
    // ROM の入口で待っていたなら、入口から入り直す（戻り番地はスタックにあるので、済めば機械語へ戻る）
    this.frames = [];
    if (!this.off) {
      // ROM の入口・RET・割り込みの番地なら、そのまま続く。枠のいる Stub の番地だけ、プロンプトから始める
      const p = this.reg(R.PC);
      if (state.entry != null) this.set(R.PC, state.entry);
      else if (p >= Stub.Work && p < WaitEnd) this.restart();
    }
    return true;
  }
}
