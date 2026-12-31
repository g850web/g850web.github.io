// SPDX-License-Identifier: GPL-2.0-or-later
// キーの割り当て：PC のキーとコントローラーのボタンを、本体のどのキーにするか。Windows 版の PadConfig.cs にあたる。
//
// 割り当ては文字列で持つ：本体のキーの名前（keyboard.js の Names）、または "SHIFT+" を付けたもの
// （"UP"、"SPACE"、"SHIFT+A" など）。"" は割り当てなし。
import { tr } from "./lang.js";
import { Codes, Names } from "./keyboard.js";

/**
 * PC のキー（KeyboardEvent.code。F1 や矢印など、文字でないキーは key と同じ名前）→ 割り当て。初めの設定
 * （Windows 版と同じ）。DEL（カーソルの所を消す）は SHIFT+INS（PC-E220 では ui/controls.js が CONST にする）。
 */
export const DefaultKeyMap = {
  Escape: "ON/BRK",
  F1: "BASIC",
  F2: "TEXT",
  F3: "CLS",
  F4: "2ndF",
  F5: "ANS",
  F6: "CONST",
  F7: "MDF",
  F8: "KANA",
  F9: "CAPS",
  Home: "CLS",
  Enter: "ENTER",
  Backspace: "BS",
  Delete: "SHIFT+INS",
  Insert: "INS",
  ArrowLeft: "LEFT",
  ArrowRight: "RIGHT",
  ArrowUp: "UP",
  ArrowDown: "DOWN",
};

/**
 * コントローラーの割り当てを作る。十字キーと左スティックは同じ向きのキー、A・B などは決まったキー（Windows 版と同じ）。
 * @param {string[]} directions 上・下・左・右の割り当て。
 * @param {Record<string, string>} rest 足す割り当て。
 * @returns {Record<string, string>} ボタンの名前（gamepad.js）→ 割り当て。
 */
function padMap([up, down, left, right], rest) {
  return {
    ...{ Up: up, Down: down, Left: left, Right: right },
    ...{ LStickUp: up, LStickDown: down, LStickLeft: left, LStickRight: right },
    ...{ A: "SPACE", B: "ENTER", Start: "ENTER", Back: "ON/BRK", Button1: "SPACE", Button2: "ENTER" },
    ...rest,
  };
}
/** コントローラーの割り当ての組。numeric が初めの設定。 */
export const PadPresets = {
  numeric: padMap(["8", "2", "4", "6"], { X: "5", Y: "0", Button3: "5", Button4: "0" }),
  cursor: padMap(["UP", "DOWN", "LEFT", "RIGHT"], { X: "SHIFT", Y: "2ndF" }),
};

/**
 * 割り当てを、一緒に押すキーと本体のキーに分ける。
 * @param {string} binding 割り当て。
 * @returns {{modifier: string, key: string}} modifier は "SHIFT"・""（なし）。
 */
export function splitBinding(binding) {
  const [, modifier = "", key] = /^(?:(SHIFT)\+(?=.))?(.*)$/.exec(binding);
  return { modifier, key };
}

/**
 * 割り当てを作る。
 * @param {string} modifier "SHIFT"・""。
 * @param {string} key 本体のキーの名前（"" なら割り当てなし）。
 * @returns {string} 割り当て。
 */
export const joinBinding = (modifier, key) => (modifier && key ? `${modifier}+${key}` : key);

/**
 * 割り当てをキーコードにする。
 * @param {string | undefined} binding 割り当て。
 * @returns {{code: number, modifier: number} | null} KeyInput.hold() に渡すもの（modifier はなければ -1）。
 *   割り当てがない、知らないキーなら null。
 */
export function bindingCodes(binding) {
  const { modifier, key } = splitBinding(binding ?? "");
  if (!(key in Codes)) return null;
  return { code: Codes[key], modifier: modifier ? Codes[modifier] : -1 };
}

/**
 * 保存してあった割り当てのうち、使えるものだけを残す。
 * @param {any} map 保存してあった値。
 * @param {Record<string, string>} fallback 保存がないときに使う割り当て。
 * @returns {Record<string, string>} 割り当て（新しいオブジェクト）。
 */
export function repairMap(map, fallback) {
  if (!map || typeof map !== "object") return { ...fallback };
  return Object.fromEntries(Object.entries(map).filter(([, binding]) => bindingCodes(binding)));
}

/**
 * PC のキーボードにはない本体のキーの並び（同じ種類でまとめる）。CAPS は、PC の Caps Lock では押せないので入れる。
 * @returns {[string, string[]][]} 見出しと、キーの名前。
 */
export function keyGroupsNotOnPc() {
  return [
    [
      tr("電源・モード・切り替え", "Power, modes and shifts"),
      ["ON/BRK", "OFF", "BASIC", "TEXT", "2ndF", "CAPS", "KANA", "CLS", "ANS", "CONST", "MDF"],
    ],
    [
      tr("計算・関数", "Calculation and functions"),
      [...["SIN", "COS", "TAN", "NPR", "DEG", "LN", "LOG", "1/x", "PI", "SQRT"], ...["x²", "^", "FSE", "R-CM", "M+"]],
    ],
  ];
}

/** コントローラーのボタンに割り当てるときに選ぶ、本体のキーの並び（同じ種類でまとめる）。 */
export function keyGroups() {
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
    digits = [..."0123456789"];
  const groups = [
    [tr("矢印・よく使うキー", "Arrows and common keys"), ["UP", "DOWN", "LEFT", "RIGHT", "SPACE", "ENTER", "ON/BRK"]],
    [tr("モード", "Modes"), ["BASIC", "TEXT", "ANS", "CONST"]],
    [tr("編集・切り替え", "Editing and shifts"), ["SHIFT", "2ndF", "CAPS", "KANA", "BS", "INS", "TAB", "CLS"]],
    [tr("英字", "Letters"), [...letters, ",", ";"]],
    [tr("数字", "Digits"), [...digits, "."]],
    [tr("計算", "Arithmetic"), ["+", "-", "*", "/", "=", "(", ")", "^"]],
  ];
  const listed = new Set(groups.flatMap(([, names]) => names));
  const others = Names.filter(name => name && !listed.has(name));
  return [...groups, [tr("関数・そのほか", "Functions and others"), others]];
}

/**
 * 画面に出す、本体のキーの名前。
 * @param {string} name Names の名前。
 * @returns {string}
 */
export function keyLabel(name) {
  const labels = {
    UP: "▲",
    DOWN: "▼",
    LEFT: "◀",
    RIGHT: "▶",
    "ON/BRK": "ON (BREAK)",
    KANA: tr("カナ", "KANA"),
    NPR: "nPr",
    DEG: "→DEG",
    PI: "π",
    SQRT: "√",
    "^": "yˣ",
    FSE: "F↔E",
    "R-CM": "R·CM",
  };
  return labels[name] ?? name;
}

/**
 * 画面に出す、割り当ての名前。
 * @param {string} binding 割り当て。
 * @returns {string} "SHIFT + A" など。割り当てなしなら「なし」。
 */
export function bindingLabel(binding) {
  const { modifier, key } = splitBinding(binding);
  if (!key) return tr("なし", "none");
  return (modifier ? modifier + " + " : "") + keyLabel(key);
}

/**
 * 画面に出す、PC のキーの名前。
 * @param {string} code KeyboardEvent.code。
 * @returns {string}
 */
export function pcKeyLabel(code) {
  const arrows = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Escape: "Esc", Space: "Space" };
  if (code in arrows) return arrows[code];
  if (/^(Key[A-Z]|Digit\d)$/.test(code)) return code.at(-1);
  if (code.startsWith("Numpad")) return tr("テンキー ", "Numpad ") + code.slice(6);
  return code;
}
