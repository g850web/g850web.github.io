// SPDX-License-Identifier: GPL-2.0-or-later
// 内蔵の本体の BASIC の表：語と中間コード、省略形。どれも純正の ROM の中身ではなく、ROM に行を打ち込んで RAM を
// PEEK して確かめたもの（説明書の付録の表とも、ほぼ同じ）。

/** BASIC の語と中間コード（FEh の次のバイト）。純正の ROM に行を打ち込んで、RAM の中身を見て確かめた。 */
export const Keywords = [
  ["ABS", 0x99], ["ACS", 0x9e], ["AHC", 0x8e], ["AHS", 0x8d], ["AHT", 0x8f], ["AND", 0xa1],
  ["APPEND", 0x72], ["AS", 0x73], ["ASC", 0xd0], ["ASN", 0x9d], ["ATN", 0x9f], ["AUTO", 0x1a],
  ["BEEP", 0x29], ["BLOAD", 0x16], ["BSAVE", 0x20], ["CALL", 0x31], ["CASE", 0x7d], ["CHR$", 0xf0],
  ["CIRCLE", 0x6f], ["CLEAR", 0x2e], ["CLOSE", 0x22], ["CLS", 0x50], ["CONT", 0x12], ["COS", 0x96],
  ["CUB", 0xbf], ["CUR", 0x89], ["DATA", 0x5e], ["DEFAULT", 0x7e], ["DEG", 0x9b], ["DEGREE", 0x26],
  ["DELETE", 0x1b], ["DIM", 0x30], ["DMS", 0x9c], ["DMS$", 0xf3], ["ELSE", 0x76], ["END", 0x5a],
  ["ENDIF", 0x4d], ["ENDSWITCH", 0x7f], ["EOF", 0xb0], ["ERASE", 0x3a], ["EXP", 0x93], ["FACT", 0x90],
  ["FILES", 0x1c], ["FIX", 0xc7], ["FOR", 0x57], ["FRE", 0xaf], ["GCURSOR", 0x68], ["GOSUB", 0x62],
  ["GOTO", 0x2b], ["GPRINT", 0x33], ["GRAD", 0x28], ["HCS", 0x8b], ["HDCOPY", 0x4c], ["HEX$", 0xf2],
  ["HSN", 0x8a], ["HTN", 0x8c], ["IF", 0x56], ["INKEY$", 0xe9], ["INP", 0xa6], ["INPUT", 0x61],
  ["INT", 0x98], ["KILL", 0x3c], ["LCOPY", 0x1f], ["LEFT$", 0xeb], ["LEN", 0xd2], ["LET", 0x58],
  ["LFILES", 0x3b], ["LINE", 0x69], ["LIST", 0x14], ["LLIST", 0x15], ["LN", 0x91], ["LNINPUT", 0x63],
  ["LOAD", 0x18], ["LOCATE", 0x51], ["LOF", 0xb2], ["LOG", 0x92], ["LPRINT", 0x64], ["MDF", 0x80],
  ["MID$", 0xea], ["MOD", 0xc6], ["MON", 0x0f], ["NCR", 0xb6], ["NEW", 0x11], ["NEXT", 0x5b],
  ["NOT", 0xa3], ["NPR", 0xb7], ["ON", 0x55], ["OPEN", 0x21], ["OR", 0xa2], ["OUT", 0x45],
  ["OUTPUT", 0x71], ["PAINT", 0x70], ["PASS", 0x13], ["PEEK", 0xa4], ["PI", 0xae], ["PIOGET", 0xa8],
  ["PIOPUT", 0x49], ["PIOSET", 0x48], ["POINT", 0xad], ["POKE", 0x32], ["POL", 0x82], ["PRESET", 0x35],
  ["PRINT", 0x60], ["PSET", 0x34], ["RADIAN", 0x27], ["RANDOMIZE", 0x25], ["RCP", 0x87], ["READ", 0x5d],
  ["REC", 0x81], ["REM", 0x59], ["RENUM", 0x17], ["REPEAT", 0x4e], ["RESTORE", 0x66], ["RETURN", 0x65],
  ["RIGHT$", 0xec], ["RND", 0xa0], ["RUN", 0x10], ["SAVE", 0x23], ["SGN", 0x9a], ["SIN", 0x95],
  ["SPINP", 0x4b], ["SPOUT", 0x4a], ["SQR", 0x94], ["SQU", 0x88], ["STEP", 0x53], ["STOP", 0x5c],
  ["STR$", 0xf1], ["SWITCH", 0x7c], ["TAN", 0x97], ["TEN", 0x86], ["THEN", 0x54], ["TO", 0x52],
  ["TROFF", 0x2d], ["TRON", 0x2c], ["UNTIL", 0x4f], ["USING", 0x2f], ["VAL", 0xd1], ["VDEG", 0xd3],
  ["WAIT", 0x2a], ["WEND", 0x7b], ["WHILE", 0x7a], ["XOR", 0xa5],
];

/** 省略形（「P.」など）の初めの文字 → 語。純正の ROM に打ち込んで確かめたもの。ここにない省略形は、短い省略形の語か、当たる語のうち一番短い語。 */
export const Abbreviations = {
  A: "ABS", B: "BEEP", C: "CONT", D: "DIM", E: "END", F: "FOR", G: "GOTO", H: "HEX$",
  I: "INPUT", K: "KILL", L: "LIST", M: "MDF", N: "NEXT", O: "ON", P: "PRINT", R: "RUN",
  S: "STOP", T: "THEN", U: "USING", V: "VAL", W: "WAIT", X: "XOR", AB: "ABS", AC: "ACS",
  AH: "AHS", AN: "AND", AP: "APPEND", AS: "ASC", AT: "ATN", AU: "AUTO", BE: "BEEP", BL: "BLOAD",
  BS: "BSAVE", CA: "CALL", CH: "CHR$", CI: "CIRCLE", CL: "CLEAR", CO: "CONT", CU: "CUB", DA: "DATA",
  DE: "DEGREE", DI: "DIM", DM: "DMS$", EL: "ELSE", EN: "END", EO: "EOF", ER: "ERASE", EX: "EXP",
  FA: "FACT", FI: "FILES", FO: "FOR", FR: "FRE", GC: "GCURSOR", GO: "GOTO", GP: "GPRINT", GR: "GRAD",
  HC: "HCS", HD: "HDCOPY", HE: "HEX$", HS: "HSN", HT: "HTN", IF: "IF", IN: "INPUT", KI: "KILL",
  LC: "LCOPY", LE: "LET", LF: "LFILES", LI: "LIST", LL: "LLIST", LN: "LNINPUT", LO: "LOAD", LP: "LPRINT",
  MD: "MDF", MI: "MID$", MO: "MON", NC: "NCR", NE: "NEXT", NO: "NOT", NP: "NPR", ON: "ON",
  OP: "OPEN", OR: "OR", OU: "OUTPUT", PA: "PASS", PE: "PEEK", PI: "PIOSET", PO: "POL", PR: "PRINT",
  PS: "PSET", RA: "RANDOMIZE", RC: "RCP", RE: "RETURN", RI: "RIGHT$", RN: "RND", RU: "RUN", SA: "SAVE",
  SG: "SGN", SI: "SIN", SP: "SPOUT", SQ: "SQR", ST: "STOP", SW: "SWITCH", TA: "TAN", TE: "TEN",
  TH: "THEN", TO: "TO", TR: "TRON", UN: "UNTIL", US: "USING", VA: "VAL", VD: "VDEG", WA: "WAIT",
  WE: "WEND", WH: "WHILE", XO: "XOR", GOS: "GOSUB", GOT: "GOTO", INP: "INPUT", INK: "INKEY$", LIN: "LINE",
  LOC: "LOCATE", LOA: "LOAD", PRE: "PRESET", PRI: "PRINT", POI: "POINT", POK: "POKE", RET: "RETURN", RES: "RESTORE",
  REP: "REPEAT", REN: "RENUM", REM: "REM", REA: "READ", REC: "REC", RAN: "RANDOMIZE", RAD: "RADIAN", ENDS: "ENDSWITCH",
  ENDI: "ENDIF", CIR: "CIRCLE", CLE: "CLEAR", CLO: "CLOSE", CON: "CONT", DEG: "DEGREE", DEL: "DELETE", DMS: "DMS$",
  INT: "INT",
};

