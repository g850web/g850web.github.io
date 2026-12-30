# PC-G850 Web Emulator PokeComG850Web

![PokeComG850Web logo](images/g850web_logo.gif)

[日本語](README.md)

An emulator of the SHARP PC-G850 series pocket computers that runs in the browser, on PCs and phones.

**Site: <https://g850web.github.io/>**

<img src="images/site-qr.png" alt="QR code of the site URL" width="160">

On a phone, scan this QR code to open it.

![PokeComG850Web drawing a sine graph in BASIC](images/en/main.png)

- **Runs without a ROM.** BASIC and machine-code programs run ([What works without a ROM](#what-works-without-a-rom)). No program or font from the original ROM is used ([why](#why-no-original-rom-is-used)).
- **Runs your own ROM too.** PC-G850, G850S, G850V and G850VS ROMs work. No ROM is included. The ROM you choose is stored only in that device's browser and is never sent anywhere.
- **Four looks.** Independently of the ROM, choose the case colour and model name ([Case](#case)).
- **Keeps the RAM.** Next time you open it, you carry on where you left off. It is saved separately for each ROM (and for no ROM).
- **Type BASIC programs by pasting.** It is typed key by key, with the machine running fast meanwhile.
- **Phone friendly.** Tap the keys on the screen. In portrait, the case is shown in two parts.
- **Works offline.** Once opened, it runs without a connection.
- **Screen-only view.** Switch it at the top right.
- **Game view.** A D-pad and four buttons under the screen.
- **Realistic afterimage.** LCD dots fade slowly, as on the real machine.
- **Colors.** Dark and light.
- **Remappable keys** for the PC keyboard and game controllers (gamepads).
- **Recording** of the screen and sound to a 1280×720 video.
- **Japanese and English.** It follows the browser's language.

## Contents

- [Getting started](#getting-started)
- [Buttons](#buttons)
- [Keys](#keys)
- [Typing in programs](#typing-in-programs)
- [Views](#views) ([Afterimage](#afterimage), [Colors](#colors))
- [Case](#case)
- [Recording](#recording)
- [Using it offline](#using-it-offline)
- [Language](#language)
- [Using your own ROM](#using-your-own-rom)
- [What works without a ROM](#what-works-without-a-rom)
- [Why no original ROM is used](#why-no-original-rom-is-used)
- [Saving, reset and erasing](#saving-reset-and-erasing)
- [Not in this version](#not-in-this-version)
- [Inside](#inside), [Build and tests](#build-and-tests), [License](#license)

## Getting started

The first time, BASIC runs without a ROM (RUN mode, with a `>` prompt). To use your own ROM, choose it with the ROM button at the top ([Using your own ROM](#using-your-own-rom)). Sound starts after you first press the screen or a key (browsers do not allow sound before you do something).

Use BASIC like this. The BASIC key is F1 on the PC keyboard. The pictures below were taken with a ROM. Without a ROM, the question in 1. does not appear and the machine starts in RUN mode.

| | |
|---|---|
| ![The screen asking MEMORY CLEAR O.K.?](images/basic-1.png)<br>**1.** The first start. The RAM is empty, so the machine asks whether it may clear it. Press Y, then the BASIC key for RUN. | ![PRINT 1+2 answered with 3](images/basic-2.png)<br>**2.** `PRINT 1+2` typed and run. Press Enter after each line. |
| ![A program typed in](images/basic-3.png)<br>**3.** The BASIC key switches to PRO, where you type a program with line numbers. | ![The program running](images/basic-4.png)<br>**4.** Switch back to RUN with the BASIC key, then type `RUN`. |

Stop a running BASIC program with the ON (BREAK) key: Esc on the PC keyboard. For things BREAK does not stop, such as machine code, use ⟲ (reset) at the top ([Saving, reset and erasing](#saving-reset-and-erasing)).

Press 2ndF and then BASIC for the assembler (ASMBL), or 2ndF and then TEXT (F2) for C (this is what the ROM does; not available without a ROM).

## Buttons

![The buttons along the top](images/en/buttons.png)

| No. | &nbsp;&nbsp;&nbsp;&nbsp;Button&nbsp;&nbsp;&nbsp;&nbsp; | What it does |
|---|---|---|
| 1 | <img src="images/button-pause.png" alt="Pause" height="28"> | Pause. Press again to go on |
| 2 | <img src="images/button-sound.png" alt="Volume" height="28"> | Show the volume control. The bar sets the volume, the button on its left mutes. Press again or anywhere else to close |
| 3 | <img src="images/button-record.png" alt="Record" height="28"> | Start [recording](#recording). Press again to stop |
| 4 | <img src="images/button-full.png" alt="Full screen" height="28"> | [Full screen](#full-screen) |
| 5 | <img src="images/en/button-view.png" alt="View" height="28"> | [Switch the view](#views) |
| 6 | <img src="images/button-keys.png" alt="Key bindings" height="28"> | Change the [key bindings](#key-bindings) |
| 7 | <img src="images/button-reset.png" alt="Reset" height="28"> | Reset the machine ([the RAM can be kept](#saving-reset-and-erasing)) |
| 8 | <img src="images/button-rom.png" alt="ROM" height="28"> | [Choose the ROM](#using-your-own-rom) and the [case](#case) |
| 9 | <img src="images/button-load.png" alt="Load machine code" height="28"> | [Load machine code](#loading-machine-code) |
| 10 | <img src="images/button-afterimage.png" alt="Afterimage" height="28"> | Use the [realistic afterimage](#afterimage). Press again to stop |
| 11 | <img src="images/button-help.png" alt="Help" height="28"> | Help. Also switches the [language](#language) and [colors](#colors), and erases the machine |

On a phone held upright, button 6 is hidden. Turn the phone sideways to see it.

Progress and errors show over the bottom of the page for a while.

## Keys

Press the keys on the screen or type on the PC keyboard. Letters, digits and symbols are on the same PC keys (symbols are sent with the machine's SHIFT). The other keys start out like this:

![PC keys for the machine's keys](images/en/keys.png)

| PC key | Machine key |
|---|---|
| Esc | ON / BREAK |
| F1, F2 | BASIC, TEXT |
| F3, Home | CLS |
| F4 | 2ndF |
| F5, F6, F7 | ANS, CONST, MDF |
| F8, F9 | KANA, CAPS |
| Backspace, Insert | BS, INS |
| Delete | DEL (SHIFT+INS) |
| Enter, arrows | ENTER, arrows |
| Ctrl+V | Send text as key presses ([Typing in programs](#typing-in-programs)) |

The on-screen SHIFT stays down until the next key.

### Key bindings

The controller button at the top sets which PC keys and controller buttons press the machine's keys. Changes apply at once and are saved in the browser. Switch between the "PC keyboard" and "Controller" tabs.

#### PC keyboard

<img src="images/en/bindings.png" alt="PC keyboard bindings" width="560">

Machine keys that a PC keyboard lacks (BASIC, TEXT, 2ndF, function keys and so on) are listed with the PC keys that press them.

- **Add**: press "+", then the PC key. If another machine key used it, it moves here.
- **Remove**: press a label with ✕.
- **Check**: when nothing is waiting, press a PC key to see which machine key it presses. If that key is in the table, its row lights up.
- **Undo**: when a letter key, F1 or similar is bound to another machine key, its original machine key appears at the top as "Changed from the defaults". Press "+" there and the original key to bring it back. "Restore defaults" restores all PC keyboard bindings.

#### Controller

<img src="images/en/bindings-pad.png" alt="Controller bindings" width="560">

A controller works once it is connected and you press any button. While one is connected, this tab opens first.

Each controller button has a row. Choose the machine key on the right, and SHIFT on its left if it should be held too. Pressing a controller button lights up its row.

You can also pick one of two sets, then change single buttons:

| Button | Numpad 2, 4, 6, 8 (default) | Cursor keys |
|---|---|---|
| D-pad, left stick | 8, 2, 4, 6 | ↑, ↓, ◀, ▶ |
| A | SPACE | SPACE |
| B, Start | ENTER | ENTER |
| X, Y | 5, 0 | SHIFT, 2ndF |
| Back | ON / BREAK | ON / BREAK |

## Typing in programs

Press Ctrl+V (⌘V on a Mac) on the page to send text, such as a BASIC program, to the machine as key presses. For a BASIC program, switch to PRO with the BASIC key first.

- A new line is sent as ENTER. Each key is held for a set time, and after ENTER there is a longer wait while the machine stores the line.
- While sending, the machine runs 8 times as fast and the sound is off. Each character takes about 8 ms (about 35 seconds for a 100-line, 4,000-character program).
- Letters are typed as the machine's CAPS setting says (upper- and lower-case letters press the same key).
- A tab becomes four spaces. Characters the machine's keys cannot type (such as kana and kanji) are left out, and you are told how many.
- Up to 4,096 characters go at once.

Loading BASIC program files is not in this version ([Not in this version](#not-in-this-version)). Machine-code files [can be loaded](#loading-machine-code).

### Loading machine code

You can load a file of machine code into RAM, both without a ROM and with your own ROM.

1. Press the down-arrow button at the top (9 in [Buttons](#buttons)).
2. Choose an Intel HEX file (.hex, .ihx) or a raw file of machine code (.bin and others). A .bin file goes to "Address" (hexadecimal, 0100 at first); a HEX file goes to the addresses written in it.
3. Press "Load".

If the machine-code area (`USER` in the monitor) is too small, it grows first; then the code is put in place and the machine enters the monitor. With "Run it after loading" ticked, the monitor calls it with `G` (at "Run address", or the first address if that is empty). The code must fit within 0100h-7FFFh and in the space left by the BASIC program and the variables.

With your own ROM, a running BASIC program is stopped with ON/BRK, and `MON`, `USER` and `G` are typed into the ROM's monitor as key presses (they show on the screen as typed). The area only grows; it never shrinks. If a machine-code program is running and does not stop, loading fails: press RESET and try again.

A `.g850` file made by "Save state" of the PC version of the emulator (the machine-code area and the BASIC program together) loads with the same button. It takes the place of the BASIC program, widens the machine-code area to the size it had when saved, puts the code in and goes back to BASIC (the load address is not used). With "Run it after loading" ticked, `RUN` is typed when it has BASIC, else `CALL` at the run address (0100h when empty; not when the machine-code area is all 00h). Only files made on a PC-G850 series ROM load.

## Views

At the top right, choose the whole case, two parts, screen only or game. "Auto" picks whole or two parts to fit the page. Add `?view=screen` to the URL to open in that view (`whole`, `split`, `game`).

| Two parts (phone held upright) | Screen only |
|---|---|
| <img src="images/en/view-split.png" alt="The case in two parts on a phone" width="260"> | <img src="images/en/view-screen.png" alt="The LCD alone" width="520"> |

In the screen-only view, double-click (double-tap) the screen to go back.

### Game

A view for playing with the phone held sideways: a D-pad at the bottom left and A, B, X, Y at the bottom right.

<img src="images/en/view-game.png" alt="A sideways phone with a D-pad and four buttons under the LCD" width="640">

- The D-pad takes diagonals too. Slide your finger without lifting it to change direction. The D-pad and buttons can be pressed together.
- The machine key each button presses is shown under its letter. Change them in the "Controller" tab of the [key bindings](#key-bindings): they are the same as the controller's D-pad and A, B, X, Y.
- ⛶ full screen makes the LCD bigger.

### Full screen

⛶ at the top right switches to full screen.

- Android, PC: ⛶ goes full screen, and again comes back. Opened from a home-screen icon, it starts in full screen.
- iPhone: browsers (Safari, Chrome and others) cannot show a page in full screen, so ⛶ shows how to put an icon on the home screen. Opened from the icon, there is no address bar. The ROM and RAM from the browser do not carry over, so choose the ROM again after opening it from the icon.

<img src="images/en/home-icon.png" alt="The steps shown when ⛶ is pressed on an iPhone" width="260">

### Afterimage

The button left of "?" turns the realistic afterimage on and off. It is green while on.

| Off (default) | On |
|---|---|
| <img src="images/afterimage-off.png" alt="A moving box without the afterimage" width="420"> | <img src="images/afterimage-on.png" alt="The LCD with a faint trail behind the moving box" width="420"> |

How fast dots turn on and fade was measured by filming a real PC-G850VS LCD at 120 frames a second. Fast-moving things look faint and leave a trail, as on the real machine. Recordings show it the same way.

### Colors

"Colors" in "?" switches between dark and light. The choice is kept for next time. The machine and recordings do not change colour.

<img src="images/en/light.png" alt="The light theme" width="560">

## Case

"Case" in the ROM window (the chip button) chooses the case colour and model name: PC-G850, G850S, G850V or G850VS. The choice is kept for next time.

- Only the picture changes. What the machine does depends on the ROM.
- The key layout and legends are those of the PC-G850V in every case.

## Recording

The red circle at the top starts recording the screen and sound. While recording, it shows a red square and the time. Press it again to stop.

<img src="images/en/record.png" alt="After stopping a recording" width="560">

After stopping, play it back to check. "Save" makes a file. Closing throws the recording away.

- Videos are 1280×720 whatever the window size or orientation, showing the whole case. In the "Screen only" and "Game" views they show just the LCD.
- The format is MP4, or WebM in browsers that cannot record MP4.
- Sound is recorded at the volume set while recording. Muted means silent.
- Up to 10 minutes. It stops by itself after 10 minutes.
- "Send with another app" appears on devices that can hand a video to another app.

## Using it offline

Once you have opened the site, the browser keeps the emulator, so it runs without a connection next time. "Works offline too." in "?" means it is ready.

- The ROM you chose and the RAM are kept in the browser too.
- Home-screen icons work the same way. On an iPhone, the icon is set up separately from the browser, so open it from the icon once while online.
- If you do not open it for a long time, the browser may delete what it kept. Then open it again while online.

When there is a new version, "A new version is ready." appears. "Update" saves the RAM and reopens with the new version. With "Later", the new version starts after you close all the pages and open it again.

## Language

If the browser's language is Japanese, the emulator is in Japanese; otherwise English. Switch with "言語 / Language" at the top of "?". The choice is kept for next time. Add `?lang=ja` to the URL to open in Japanese (`en` for English).

Only the emulator's own words change. The legends on the machine and the text on its LCD do not (the PC-G850 series was sold in Japan, and the machine's words come from the ROM).

## Using your own ROM

Press the ROM button (the chip) at the top and choose a file with "Choose a ROM": the machine restarts with it.

<img src="images/en/rom.png" alt="The ROM window" width="560">

- PC-G850, G850S, G850V and G850VS ROMs work. Use a ROM dumped from your own machine (dumping tool: [RomDump in pc-g850_tools](https://github.com/litchi-gh/pc-g850_tools/tree/main/RomDump)).
- The file is the 16KB pages in order (18 pages for the PC-G850, 19 for the PC-G850S, 22 for the PC-G850V and G850VS). The 64-byte RAM image of g800 in front is also accepted. It is the same as for the Windows/Linux [PC-G850 emulator](https://github.com/litchi-gh/pc-g850_emulator_pockecom/blob/main/docs/manual/02_ROM.md).
- PC-E200 series, PC-G813, G815 and other ROMs are not supported. Choosing one tells you so.
- The ROM is stored in that device's browser and used from then on. It is never sent anywhere.
- "Start without a ROM" and "Start with the saved ROM" switch between the two. "Delete the saved ROM" removes it from the browser and goes back to no ROM.
- Add `?rom=builtin` to the URL to run without a ROM even when one is saved.

## What works without a ROM

BASIC and machine-code programs run. Instead of the machine's ROM, the emulator does the following itself.

- **BASIC**: typing, editing (the PRO mode list and the edit form) and running programs, calculations, the screen, graphics (`PSET`, `LINE`, `CIRCLE`, `PAINT`, `GPRINT` and so on), sound (`BEEP`), and statements such as `IF...THEN...ELSE...ENDIF`, `SWITCH`, `REPEAT` and `WHILE`.
- **Calls from machine code**: the published ROM entry points (showing characters, reading keys and so on). Write machine code with `POKE` or [load it from a file](#loading-machine-code), and run it with `CALL` or `G` in the monitor.
- **Machine-code monitor**: enter it with `MON`. `USER` (reserve the machine-code area) and `G` (call an address) work. The BASIC key goes back to BASIC.

The following do not work. For them, run [your own ROM](#using-your-own-rom).

- Monitor commands other than `USER` and `G`, the assembler, C, CASL, text editor and STAT mode
- File statements (`SAVE`, `LOAD`, `BSAVE`, `OPEN` and so on), the printer and the 11-pin port
- `AUTO`, and the all-reset (to clear the RAM, use "Erase RAM and start afresh" in "?")

It does not behave exactly like the ROM.

- Characters look different from the real machine (the font was drawn without the original one). Character positions, dots, lines, circles and `PAINT` patterns match dot for dot.
- The last digit of a function's result may differ from the real machine.
- BASIC statements and calls from machine code may take a different time. Games may run at a slightly different speed.
- Machine code that calls an address inside the ROM directly, instead of a published entry point, or that reads the ROM, does not work.

The list of known differences is in [DIFFERENCES_en.md](DIFFERENCES_en.md).

## Why no original ROM is used

- BASIC and the ROM routines that machine code calls are merely simulated in JavaScript.
- What the ROM does is written in JavaScript in `docs/js/builtin/`. The CPU runs only the machine code you write and a few short instructions that pass time.
- No disassembly of the original ROM was looked at. The original ROM was run in the emulator only to compare the screen and the RAM.
- The font was drawn without using the original one.
- There is no program from the original ROM where the ROM sits. Only short instructions are placed there; the rest is pseudo-random numbers made by calculation.
- Neither the repository nor any distributed file contains the original ROM, and the page never fetches one from anywhere. A ROM is used only when you choose your own.

How it was made, what it was based on and what was kept the same as the original: [ORIGINALITY_en.md](ORIGINALITY_en.md).

## Saving, reset and erasing

- **Saving**: the RAM is saved in the browser every 10 seconds and when you leave the page, and you carry on from there next time. It is saved separately for each ROM. With several tabs open, you carry on from the tab used last.
- **Reset**: ⟲ at the top, or the RESET hole on the machine. The machine asks `MEMORY CLEAR O.K.? (Y/N)`: press N to keep the RAM, Y to clear it (as on the real machine). Without a ROM it does not ask, and keeps the RAM.
- **Erase**: "Erase RAM and start afresh" at the bottom of "?". Everything in RAM (BASIC programs and so on) is lost, and the machine asks `MEMORY CLEAR O.K.?` as on its first start (without a ROM it does not ask, and starts with empty RAM).

## Not in this version

- No loading or saving of program files (BAS and so on), no programs in the URL, no sharing. BASIC programs can be typed in by [pasting](#typing-in-programs). Machine-code files (BIN, HEX) [can be loaded](#loading-machine-code).
- The 11-pin port (SIO, printer, cassette) is not connected.
- PC-E200 series, PC-G813, G815 and other ROMs are not supported.

The Windows/Linux [PC-G850 emulator](https://github.com/litchi-gh/pc-g850_emulator_pockecom) does these.

## Inside

| Where | What |
|---|---|
| `docs/` | The published page (the GitHub Pages source) |
| `docs/g850core.js`, `docs/g850core.wasm` | The emulation core (built from `native/`) |
| `docs/sw.js` | The Service Worker that keeps the files for offline use (its list is written by `tools/offline.mjs`) |
| `docs/js/` | Screen, keys, controllers, sound, recording, saving and so on (what each file does: [SOURCE.md](SOURCE.md), in Japanese) |
| `docs/js/builtin/` | The machine used without a ROM (BASIC and the ROM entry points, done in JavaScript) |
| `native/` | Source of the core (Z80 and the PC-G850 machine; the same as `src/native` of the Windows/Linux version, except the calls for the no-ROM machine, which only the web version has) |
| `tests/` | Tests |
| `tools/` | Core build, offline list, README pictures |
| `images/` | Pictures for this README (taken with `tools/screenshots.py`) |

## Build and tests

Building the core needs Emscripten.

```sh
tools/build.sh
```

Tests run with Node.js (18 or later). Tests that use a ROM take your ROM file (without it they are skipped).

```sh
node tests/files.test.mjs
node tests/rom.test.mjs
node tests/afterimage.test.mjs
node tests/builtin.test.mjs
node tests/boot.test.mjs ROMFILE
node tests/romload.test.mjs ROMFILE
```

Offline behaviour, RAM saving and hand-off between tabs are checked with Chrome and [uv](https://docs.astral.sh/uv/). The ROM goes only into a temporary browser for the test.

```sh
uv run --no-project --with playwright python tests/offline_test.py ROMFILE
uv run --no-project --with playwright python tests/saving_test.py ROMFILE
```

After changing anything in `docs/`, regenerate the list of offline files before publishing. If it is stale, people who opened the site before do not get the new version (`files.test.mjs` checks it).

```sh
node tools/offline.mjs
```

To open it locally, serve `docs/` with any web server (WebAssembly does not load from `file://`).

```sh
python -m http.server 8000 --directory docs
```

On `localhost`, offline use is off so that changed files show at once.

Retake the pictures in this README with the command below. It needs Chrome and [uv](https://docs.astral.sh/uv/). The LCD shows what the ROM draws.

```sh
uv run --no-project --with playwright --with pillow --with segno python tools/screenshots.py ROMFILE
```

## License

GPL-2.0-or-later ([LICENSE](LICENSE)). The core includes code from superzazu/z80 (MIT) and g800 (BSD-2-Clause). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

SHARP and PC-G850 are trademarks of their owners. This project is not affiliated with Sharp Corporation.
