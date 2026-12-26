# Differences from running with a ROM

[← README](README_en.md) ｜ [日本語](DIFFERENCES.md)

Without a ROM (the built-in machine), PokeComG850Web does not behave exactly as it does with a ROM. This page lists the known differences. They were found by running the original PC-G850V ROM in the same emulator, doing the same things, and comparing the screen and the RAM (2026-12-26).

When you need the real machine's behaviour, run it with [your own ROM](README_en.md#using-your-own-rom).

## Not available

- The machine-code monitor (`MON`), the assembler, C, CASL, the text editor (TEXT key) and the statistics (STAT) mode. It always starts in BASIC.
- File statements: `SAVE`, `LOAD`, `FILES`, `LFILES`, `KILL`, `BSAVE`, `BLOAD`, `OPEN`, `CLOSE`, `INPUT #`, `PRINT #`, `EOF`, `LOF`, `LNINPUT`
- The printer and the 11-pin port: `LLIST`, `LCOPY`, `HDCOPY`, `PIOGET`, `SPINP`. `LPRINT` only evaluates its expressions; `PIOSET`, `PIOPUT` and `SPOUT` do nothing.
- `AUTO`, `TRON` (`TRON` does nothing) and `PASS` (does nothing).
- The all-reset. To erase RAM, use "Erase RAM and start afresh" in the "?" window.

## Where to put machine code

With no machine-code monitor, `USER` cannot reserve a machine-code area. Write the code with `POKE` and call it with `CALL`. You can use the free space between the BASIC program and the variables, but it is not protected: it can be overwritten when the program or the variables grow.

## After reloading the page

- A running BASIC program stops and you are back at the prompt. `CONT` continues from the statement where it stopped (if it was waiting in `INPUT`, it asks again). With a ROM, it simply carries on.
- Machine code keeps running. But if a BASIC program called it with `CALL`, returning from the machine code goes back to the prompt, not to the rest of the BASIC program.

## Calculation

- It calculates with the same number of digits as the real machine (12 inside, 10 shown) and truncates and rounds the same way. All the calculations compared (overflow, cancellation, rounding, functions) gave the same answers.
- The method of calculation is different, though, so the last digit of a function result can differ from the real machine.

## Timing

- The times of the dot and line statements (`PSET`, `LINE`, `CIRCLE`, `PAINT` and so on), `PRINT` and `CLS` were matched to times measured by repeating the same statement on the original ROM. In the forms compared, they were within 20% of the real machine (2026-12-26).
- Other BASIC statements and the routines machine code calls do not take the same time as on the real machine. Games can run a little faster or slower.
- Drawings that take long (a large `CIRCLE`, `PAINT` and so on) appear bit by bit on the real machine; the built-in machine draws everything first and then waits the same time.
- The cursor can start blinking at a slightly different moment (its shape and speed are the same).

## Screen

- The font was drawn without using the original font, so the characters look different. Where characters appear, and dots, lines, circles and `PAINT` patterns, match dot for dot.
- When editing in PRO mode, pressing ↑ on the top row does not bring up the previous line.

## Machine-code programs

- Programs that use the published entry points (show a character BE62h, show a string BFF1h, read a key BE53h and BCFDh, and so on; the list is in [SOURCE.md](SOURCE.md#内蔵の本体docsjsbuiltin), in Japanese) work. The returned register values and what happens at the screen edge were checked against the real machine.
- Programs that call addresses inside the ROM directly, or read the ROM's contents, do not work, because the addresses and contents of the programs in the ROM differ from the real machine.
