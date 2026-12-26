// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の USING の書式：# の桁、「.」、「,」（3 桁ごと）、^（指数）、& の文字の欄（説明書）。
import { BasicError, Fault } from "./errors.js";
import { round } from "./num.js";

/**
 * 書式を読む。
 * @param {string} format
 * @returns {{number: object | null, text: number | null}} 数の欄と、文字の欄の幅。
 * @throws {BasicError} 欄がないとき（ERROR 71）。
 */
export function parseFormat(format) {
  const number = /([#,]+)(\.#*)?(\^)?/.exec(format),
    text = /&+/.exec(format);
  if (!number && !text) throw new BasicError(Fault.Using);
  return {
    number: number && {
      whole: number[1].length,
      fraction: number[2] ? number[2].length - 1 : 0,
      dot: !!number[2],
      comma: number[1].includes(","),
      power: !!number[3],
    },
    text: text && text[0].length,
  };
}

/**
 * 数を、数の欄の形の文字にする（符号も # の 1 桁を使う）。
 * @param {import("./num.js").Num} v
 * @param {{whole: number, fraction: number, dot: boolean, comma: boolean, power: boolean}} field
 * @returns {string}
 * @throws {BasicError} 入らないとき（ERROR 70）。
 */
export function formatNumber(v, { whole, fraction, dot, comma, power }) {
  const sign = v.neg ? "-" : "";
  if (power) {
    const r = round(v),
      digits = r.zero ? "0".repeat(10) : (r.m / 100n).toString(),
      e = r.zero ? 0 : r.e,
      out = sign + digits[0] + (dot ? "." + digits.slice(1, 1 + fraction).padEnd(fraction, "0") : "") +
        (e < 0 ? "E-" : "E ") + String(Math.abs(e)).padStart(2, "0");
    return out.padStart(whole + (dot ? fraction + 1 : 0) + 4);
  }
  // 小数部の桁より下は切り捨てる（純正で、8/3 が 2.66 になるのを確かめた）
  const r = round(v),
    digits = (r.m / 100n).toString(),
    point = r.zero ? 0 : r.e + 1,
    scaled = point + fraction <= 0 ? "0" : point >= 0 ? digits.padEnd(point + fraction, "0").slice(0, point + fraction) : digits.slice(0, point + fraction);
  let int = (scaled.replace(/^0+(?=.)/, "") || "0").padStart(fraction + 1, "0"),
    frac = "";
  if (fraction) {
    frac = int.slice(-fraction);
    int = int.slice(0, -fraction);
  }
  if (comma) int = int.replace(/\B(?=(\d{3})+$)/g, ",");
  int = sign + int;
  if (int.length > whole) throw new BasicError(Fault.CantPrint);
  return int.padStart(whole) + (dot ? "." + frac : "");
}
