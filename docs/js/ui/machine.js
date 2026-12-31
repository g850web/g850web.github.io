// SPDX-License-Identifier: GPL-2.0-or-later
// 動かしている本体と、それにつながる画面・キー・音。ページのどのファイルからも使う。
import { Afterimage } from "../afterimage.js";
import { Sound } from "../audio.js";
import { BuiltinCore } from "../builtin/machine.js";
import { Core } from "../core.js";
import { KeyInput } from "../keyboard.js";
import { keysG850 } from "../layout.js";
import { Screen } from "../screen.js";
import { $ } from "./dom.js";

/** 選べる外観（キーの並びは同じで、色と型番が違う）。 */
export const Appearances = ["PC-G850", "PC-G850S", "PC-G850V", "PC-G850VS"];

/** いまの状態。どれも起動（app.js の boot()）で決まり、それまでは null か false。 */
export const app = {
  /** エミュレーションのコア（wasm）。 */
  mod: null,
  /** @type {import("../core.js").Core | null} 本体（ROM がなければ、ROM を使わない内蔵の本体）。 */
  core: null,
  /** @type {{bytes: Uint8Array, name: string} | null} 使っている ROM（romwindow.js の loadRom() の戻り値。内蔵の本体なら null）。 */
  rom: null,
  /** 起動が終わったか（それまでは、本体を動かさず、操作も受け付けない）。 */
  booted: false,
  /** 一時停止しているか。 */
  paused: false,
  /** プログラムを読み込んでいる途中か（programs.js）。 */
  loading: false,
  /**
   * 最後に読み込んだプログラム（programs.js の startProgram()。なければ null）。共有と SAVE に使う。
   * @type {{name: string, bytes: Uint8Array, url: string | null, options: object, kind: string, call: number | null, range: number[] | null} | null}
   */
  lastProgram: null,
  /** このページの URL に入っていたプログラム（lastProgram にしたもの。なければ null）。ホーム画面のアイコンの案内に使う。 */
  urlProgram: null,
  /** URL でプログラムを指定して開いたか（そのときは、RAM の中身をこの端末に保存しない）。 */
  programSession: false,
  /** 「もう一度実行」で最後に CALL した番地（なければ null）。 */
  lastCall: null,
};

export const sound = new Sound();
/** 液晶のドットの濃さ（残像）。 */
export const afterimage = new Afterimage();
export const screen = new Screen($("lcd"), keysG850());

export const input = new KeyInput(
  () => app.core,
  (name, down) => screen.setPressed(name, down),
);

/** 使っている ROM で本体を作る（前の本体があれば捨てる）。RAM は空になる。ROM がなければ内蔵の本体。 */
export function newCore() {
  app.core?.dispose();
  app.core = app.rom ? new Core(app.mod, app.rom.bytes) : new BuiltinCore(app.mod);
}
