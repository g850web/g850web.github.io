# Why no original ROM is used

[← README](README_en.md) ｜ [日本語](ORIGINALITY.md)

When it runs without a ROM, PokeComG850Web uses neither the program nor the font of the original ROM. This page says how it was made and what was kept the same as the original.

## How it is built

- BASIC and the ROM routines that machine code calls are merely simulated in JavaScript.
- What the ROM does (BASIC, the screen, keys, sound, entry points called from machine code) is written in JavaScript in `docs/js/builtin/`. It does not imitate the ROM's instructions; JavaScript does the work itself.
- The CPU (the wasm core) runs only machine code that the user writes, a short sequence of instructions that passes time (11 bytes), and 8 bytes that clear the interrupt and return.
- When machine code calls a ROM entry point, the CPU stops there, JavaScript does the work, and then it returns.
- The ROM area (8000h to FFFFh) is built inside the page by `docs/js/builtin/image.js`. Only the short instructions above are placed there; the rest is pseudo-random numbers made by calculation.
- The font is not placed in the ROM area; JavaScript draws on the LCD directly.
- The repository contains no ROM file. The page uses a ROM only when the user chooses their own.

## How it was made and what it is based on

- No disassembly of the original ROM was looked at. The original ROM was neither disassembled nor traced.
- The original ROM was run in the emulator only to compare, for the same key presses, the screen and the RAM (what `PEEK` reads) with the built-in machine. For calls from machine code, the returned register values were written to RAM and compared. The comparisons were used only to match the behaviour.
- Most of the conventions (what BASIC statements and functions do, how it is operated, error numbers, the character table) are in this public document:
  - *SHARP Pocket Computer PC-G850V(S) Users Guide* (an English guide by Jack W. Hsu, version 3.0, 2018)
- The ROM entry addresses, their register use and the fixed RAM addresses come from these public documents:
  - akiyan.com, "PC-G850 technical data" <https://www.akiyan.com/pc-g850_technical_data>
  - Gadget Factory, "Work area" <http://park19.wakwak.com/~gadget_factory/factory/pokecom/workarea.html>
  - ver0, "PC-G800 series IOCS" <https://ver0.sakura.ne.jp/doc/pcg800iocs.html>
  - 坂田義幸, *Z80ポケコン入門：PC-E200・G801 Z80マシン語入門からメカトロ工作まで* (an introduction to Z80 pocket computers, Kohgakusha, 1988): the I/O map and the entries of the main IOCS routines (one character BE62h, a string BFF1h, the same character n times BFEEh, and others)
- Details the documents do not cover (where things appear on the screen, the cursor's shape and blinking, the `PAINT` patterns, part of the operator precedence, which cases give an error, and so on) were matched by running the original ROM and watching from outside.
- The font is based on the built-in font of PokeComE500Web (the same author's web emulator of the PC-E500; drawn without using the original font), with the missing characters drawn to match the PC-G850 character table.

## What was kept the same

So that existing programs run, the following are the same as the original.

| Kept the same | Why |
|---|---|
| Statement names, intermediate codes, the line format | They decide what a program looks like in memory |
| Error numbers and messages | They appear on the screen |
| Key codes, values of `INKEY$` | Games tell keys apart with them |
| Published ROM entry addresses, arguments and return values | Machine-code programs call them |
| Fixed RAM addresses (start and end of the program, where variables are, and so on) and their values at start-up | BASIC and machine-code programs read and write them directly |
| The machine-code area (from 0100h; its end + 1 at 7FFEh) and what `USER` does to RAM | Machine-code programs expect to be placed in that area |
| Number of digits and rounding, time taken by BASIC statements | Results and game speed stay the same |
| How things appear on the screen (right-aligned results, the `LIST` format, the edit form) | It looks and works the same |
| Where the character shapes sit (the two bytes at FFD4h of page 4 give the table's address; from character 10h on, 5 columns per character). Checked on the original ROM: machine code read the table and compared it with the characters the ROM entry BE62h puts on the screen. The shapes in the table are this machine's own | Some games draw text with the shapes they read from the ROM |
