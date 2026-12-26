// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC のエラー。番号は画面の「ERROR 番号」に出るもの（説明書の付録のエラーの表）。

export const Fault = {
  Syntax: 10,
  Mode: 12,
  CantContinue: 13,
  NoProgram: 14,
  BsaveAddress: 15,
  Overflow: 20,
  DivisionByZero: 21,
  IllegalCall: 22,
  Duplicate: 30,
  NoDim: 31,
  Subscript: 32,
  OutOfRange: 33,
  UndefinedLine: 40,
  IllegalLine: 41,
  Renum: 43,
  BadLine: 44,
  Nesting: 50,
  NoGosub: 51,
  NoFor: 52,
  OutOfData: 53,
  Buffer: 54,
  StringTooLong: 55,
  OutOfMemory: 60,
  NoEndif: 61,
  NoRepeat: 62,
  NoWhile: 63,
  NoWend: 64,
  ExtraCase: 66,
  NoEndswitch: 68,
  NoSwitch: 69,
  CantPrint: 70,
  Using: 71,
  Io: 72,
  NotOpen: 85,
  AlreadyOpen: 86,
  PastEnd: 87,
  Type: 90,
  FixedType: 91,
  Password: 92,
  Protected: 93,
  NotFound: 94,
  BadFileName: 95,
};

/** BASIC のエラー。 */
export class BasicError extends Error {
  /** @param {number} number Fault の番号。 */
  constructor(number) {
    super(`BASIC error ${number}`);
    this.number = number;
  }
}

/** 文の間違い（Syntax error）を投げる。 @returns {never} */
export function syntax() {
  throw new BasicError(Fault.Syntax);
}

/** 実行を終えて、プロンプトに戻る合図。 */
export class Finish extends Error {
  /** @param {boolean} [mark=true] プロンプトの「>」を出すか。 */
  constructor(mark = true) {
    super("finish");
    this.mark = mark;
  }
}
