# PC-G850 Web Emulator PokeComG850Web

![PokeComG850Web logo](images/g850web_logo.gif)

[日本語](README.md)

An emulator of the SHARP PC-G850 series pocket computers that runs in the browser, on PCs and phones.

**Site: <https://g850web.github.io/>**

<img src="images/site-qr.png" alt="QR code of the site URL" width="160">

On a phone, scan this QR code to open it.

![PokeComG850Web drawing a sine graph in BASIC](images/en/main.png)

- **Runs without a ROM.** BASIC and machine-code programs run ([What works without a ROM](#what-works-without-a-rom)). No program or font from the original ROM is used ([why](#why-no-original-rom-is-used)).
- **Runs your own ROM too.** Besides the PC-G850 series, ROMs of the PC-E200 series (PC-E200, E220, G801, G802, G811 ...), the PC-G813 and the PC-G815 work. No ROM is included. The ROM you choose is stored only in that device's browser and is never sent anywhere.
- **Four looks.** Independently of the ROM, choose the case colour and model name ([Case](#case)).
- **Keeps the RAM.** Next time you open it, you carry on where you left off. It is saved separately for each ROM (and for no ROM).
- **Loads program files.** BAS (text), BIN, HEX and the PC version's .g850. BASIC goes straight into RAM in the machine's own form.
- **Programs in the URL.** A program is loaded and run when the page opens.
- **Sharing.** A program you loaded, or the BASIC program in RAM, becomes a URL to pass on as a QR code or a short URL.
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
- [Loading a program](#loading-a-program)
- [Saving a program](#saving-a-program)
- [Typing in programs](#typing-in-programs)
- [Programs in the URL](#programs-in-the-url)
- [Sharing](#sharing)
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

TEXT (F2) opens the text editor; press 2ndF and then BASIC for the assembler (ASMBL), or 2ndF and then TEXT (F2) for C (this is what the ROM does; not available without a ROM).

## Buttons

![The buttons along the top](images/en/buttons.png)

| No. | &nbsp;&nbsp;&nbsp;&nbsp;Button&nbsp;&nbsp;&nbsp;&nbsp; | What it does |
|---|---|---|
| 1 | <img src="images/button-program.png" alt="LOAD" height="28"> | [Load a program](#loading-a-program) |
| 2 | <img src="images/button-save.png" alt="SAVE" height="28"> | [Save a program](#saving-a-program) |
| 3 | <img src="images/button-pause.png" alt="Pause" height="28"> | Pause. Press again to go on |
| 4 | <img src="images/button-sound.png" alt="Volume" height="28"> | Show the volume control. The bar sets the volume, the button on its left mutes. Press again or anywhere else to close |
| 5 | <img src="images/button-record.png" alt="Record" height="28"> | Start [recording](#recording). Press again to stop |
| 6 | <img src="images/button-share.png" alt="Share" height="28"> | [Share by URL or QR code](#sharing) |
| 7 | <img src="images/button-full.png" alt="Full screen" height="28"> | [Full screen](#full-screen) |
| 8 | <img src="images/en/button-view.png" alt="View" height="28"> | [Switch the view](#views) |
| 9 | <img src="images/button-keys.png" alt="Key bindings" height="28"> | Change the [key bindings](#key-bindings) |
| 10 | <img src="images/button-reset.png" alt="Reset" height="28"> | Reset the machine ([the RAM can be kept](#saving-reset-and-erasing)) |
| 11 | <img src="images/button-rom.png" alt="ROM" height="28"> | [Choose the ROM](#using-your-own-rom) and the [case](#case) |
| 12 | <img src="images/button-afterimage.png" alt="Afterimage" height="28"> | Use the [realistic afterimage](#afterimage). Press again to stop |
| 13 | <img src="images/button-help.png" alt="Help" height="28"> | Help. Also switches the [language](#language) and [colors](#colors), and erases the machine |

On a narrow screen, LOAD and SAVE show only their pictures too. On a phone held upright, button 9 is hidden. Turn the phone sideways to see it.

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
| Delete | DEL (SHIFT+INS; the DEL key with a PC-E220 ROM) |
| Enter, arrows | ENTER, arrows |
| Ctrl+V | Send text as key presses ([Typing in programs](#typing-in-programs)) |

With a PC-E220 ROM the machine's keys are labelled unlike the G850's, so F2 is BASIC, F1 is CAL, and F5, F6 and F8 are CONST, DEL and ANS.

A short press on SHIFT on the screen keeps it down until the next key. After a long press, or when another key is pressed while it is held, it comes up when you let go. The PC's Shift on its own holds the machine's SHIFT while it is down (for games that use SHIFT as a button).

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

## Loading a program

Press "LOAD", give the program in one of these ways and press "Load". It works both without a ROM and with your own ROM.

<img src="images/en/program.png" alt="The dialog for loading a program" width="560">

- **File**: choose a BAS, BIN, HEX or G850 file on the device.
- **URL**: give where the file is.
- **BASIC source**: paste the text. "Make a URL and QR code of the source" makes a URL and QR code with that source in the [Sharing](#sharing) dialog; closing it brings you back here.

Untick "Run it after loading" to load without running. On a PC you can also drop a file on the page (it runs straight away; if there is a BASIC program in RAM, you are asked first whether to replace it). Files of up to 256KB load.

- **BAS (BASIC in text)** is put into the machine's own form (tokens) and takes the place of the current program (as if every line had been typed in PRO mode; the variables are kept). With "Run it after loading", the emulator then types `RUN`. The text may be UTF-8 or Shift_JIS, with half-width kana. Lines without a line number are left out and counted (a file with more such lines than numbered ones, or a web page, is refused). A character the machine does not have, or a line that is too long, is reported with its line, and nothing changes.
- **BIN** is a raw file of machine code. It goes to "BIN address" (hex). When that is empty, a name such as `7000.BIN` gives the address; otherwise it is 0100h.
- **HEX** is Intel HEX (.hex, .ihx). It goes to the addresses written in it.
- **G850** is the machine-code area and the BASIC program, made by "Save state" of the PC version (Windows, Linux) of the emulator or by "SAVE" here. If it has BASIC, that takes the place of the current program (otherwise the current program stays); it widens the machine-code area to the size it had when saved, and writes the area from 0100h. Only files made on a ROM of the same family as the current one (PC-G850 series, PC-E200 series, PC-G813, PC-G815) load.

For BIN and HEX, a machine-code area (`USER` in the monitor) that is too small grows first; then the code is put in place and the machine enters the monitor. With "Run it after loading", the emulator then runs it with `G` in the monitor (at "Run address of machine code", or where the code starts if that is empty). A G850 file is run with `RUN` when it has BASIC, else with `CALL` at the machine-code area (0100h when the run address is empty; not when the area is all 00h). Code must fit within 0100h-7FFFh and in the space left by the BASIC program and the variables. The area only grows; it never shrinks.

With your own ROM, a running program is stopped with ON/BRK, and `MON`, `USER`, `G`, `RUN` and so on are typed into the ROM's monitor and BASIC as key presses (they show on the screen as typed). When the RAM is empty and the machine asks `MEMORY CLEAR O.K.?`, Y is answered first. If a machine-code program is running and does not stop, loading fails: reset and try again.

### Running it again

With a program in RAM, "Run the program in RAM again" shows at the top of the "LOAD" dialog. It starts a program that has ended without loading it again. Pressed while the program runs, it stops it and starts from the top.

- **BASIC (RUN)**: runs the BASIC program in RAM with `RUN`.
- **Machine code (CALL)**: `CALL`s the address beside it. It holds the address you last `CALL`ed with this button or the address of the machine code loaded last (if neither, 0100h when the machine-code area holds something), and you can change it. After you load another program, the address you `CALL`ed before is not used.

## Saving a program

"SAVE" makes a file of the program in the machine and saves (downloads) it to the device. "LOAD" loads the file again.

<img src="images/en/save.png" alt="The dialog for saving a program" width="560">

- **BASIC**: the program in RAM now, in one of two forms.
  - **The machine's form**: the tokens as they are, as `.G850` (without the machine-code area). Nothing is lost, and the PC version loads it too.
  - **Text**: `.BAS`, to read and edit in a text editor on a PC. Half-width kana are kept, but graphic characters and the like become "?".
- **Machine code**: a range of memory (start and end addresses in hex) as `.BIN` (the bytes only) or `.HEX` (Intel HEX, with the addresses). At first it holds the range of the BIN or HEX loaded last, or the machine-code area.
- **The machine-code area and the BASIC program**: the area from 0100h and the BASIC program together, as `.G850`. It is the form of "Save state" in the PC version.

## Typing in programs

Press Ctrl+V (⌘V on a Mac) on the page to send text, such as a BASIC program, to the machine as key presses. For a BASIC program, switch to PRO with the BASIC key first.

- A new line is sent as ENTER. Each key is held for a set time, and after ENTER there is a longer wait while the machine stores the line.
- While sending, the machine runs 8 times as fast and the sound is off. Each character takes about 8 ms (about 35 seconds for a 100-line, 4,000-character program).
- Letters are typed as the machine's CAPS setting says (upper- and lower-case letters press the same key).
- A tab becomes four spaces. Characters the machine's keys cannot type (such as kana and kanji) are left out, and you are told how many.
- Up to 4,096 characters go at once.

A long program goes in without waiting for the typing when pasted into "BASIC source" in "LOAD" ([Loading a program](#loading-a-program)).

## Programs in the URL

Add these to the URL of the site to load a program when it opens. The first one starts with `?`, and the others are joined with `&` (for example `?bin=GAME.BIN&at=7000`).

| Write | Meaning |
|---|---|
| `?bas=GAME.BAS` | Loads BASIC in text and RUNs it (read as BASIC even if the name has no extension) |
| `?bin=GAME.BIN` | Puts a BIN in place and runs it (`G` in the monitor) |
| `?file=GAME.HEX` | The kind of file is told by its extension and contents (HEX, G850 and so on) |
| `&at=7000` | Address to put the BIN at (hex) |
| `&call=7000` | Address to run the machine code at (hex) |
| `&reserve=1000` | Before loading, widens the machine-code area from 0100h to this size (bytes in hex, up to 7700; it never shrinks). Works without a program too |
| `&run=0` | Loads without running |
| `?basic=10%20PRINT%201` | BASIC source itself (URL-encoded) |
| `?z=…&n=GAME.BAS` | A program compressed into the URL (made by "Share") |
| `&view=screen` | Opens in the screen-only view (`whole`: the whole case, `split`: in two parts, `game`: the game view, `auto`: to fit the page) |
| `&rom=builtin` | Runs without a ROM even if you saved your own |
| `&lang=en` | Shows the page in English (`ja`: Japanese) |

Example: <https://g850web.github.io/?bas=samples/HELLO.BAS> (loads and runs the sample HELLO.BAS)

The URL of a file is a path relative to the page, or a URL on another site. Another site has to allow loading from other sites. GitHub does: `github.com/…/raw/…` and `github.com/…/blob/…` URLs are turned into `raw.githubusercontent.com` ones before loading. This site, opened over https, cannot load http URLs. Files of up to 256KB load.

With a program in the URL, the RAM is not saved on this device, and the message after loading says so. What was saved before is kept as it was ("Erase RAM and start afresh" does not erase it either).

## Sharing

The share button makes a URL that loads and runs a program as soon as it is opened, and the QR code of that URL.

<img src="images/en/share.png" alt="The dialog that makes the URL and QR code" width="560">

You can share:

- the program loaded last (by its URL, if it is a file on another site)
- the BASIC program in RAM now (in the machine's own form, so graphic characters are kept)
- the BASIC source pasted into "LOAD" (when you come from "Make a URL and QR code of the source" there)
- no program (just this site)

"View when opened" chooses the view of the page: whole, split, screen only or game (`view=`). "Game" suits games played on a phone.

For machine code you can give the run address (leave it empty to choose automatically). You can also give the size to widen the machine-code area to (`reserve=`). Untick "Run it after loading" to have the URL only load the program (`run=0`). "Send with another app" hands the URL to the device's share menu (shown only in browsers that have one).

The program itself is compressed with deflate, written in base64url and put in `z` in the URL. Nothing is stored on a server. If the URL is long, "Make short URL" shortens it (up to 5,000 characters). In a URL over 4,000 characters, `z` goes after `#` (`?n=GAME.BAS#z=…`). Only this button and "Share on X" send the URL to the outside service [is.gd](https://is.gd/).

The longer the URL, the finer the squares of the QR code. For BASIC source over about 400 bytes, a short URL gives a coarser QR code that is easier to scan. About 9,000 bytes of source fit in a URL that can be shortened. For a larger program, put the file on GitHub or a similar place, load it by its URL and then share: the URL stays short whatever the size.

### Share on X

"Share on X" makes a short URL and a picture with the screen of the machine and the QR code to post on X. The screen is as it was when you pressed the share button. It is left out when you share pasted source, and also when the URL is so long that the QR code would be too fine; the QR code is then drawn larger.

<img src="images/en/share-x.png" alt="The dialog for posting on X" width="560">

- PC: it shows the picture and the steps. Press "Copy the picture and open X", then press Ctrl+V (⌘V on a Mac) in the text box of the post page to attach the picture. The post page of X cannot take a picture any other way.
- Phone: it hands the picture and text to the share menu. Choose X in the list.

## Views

At the top right, choose the whole case, two parts, screen only or game. "Auto" picks whole or two parts to fit the page. The URL can choose the view too ([`view=`](#programs-in-the-url)).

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
- iPhone: browsers (Safari, Chrome and others) cannot show a page in full screen, so ⛶ shows how to put an icon on the home screen. Opened from the icon, there is no address bar. The ROM and RAM from the browser do not carry over, so choose the ROM again after opening it from the icon. If you have loaded a program, "Reopen with the program" in the steps makes an icon that starts with that program (changes made when opened from that icon are not saved).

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

The picture of the machine follows the model of the ROM in use. "Case" in the ROM window (the chip button) chooses the case colour and model name within that family. The choice is kept for next time.

| ROM | Case at first | Cases to choose from |
|---|---|---|
| None, PC-G850 series | PC-G850V | PC-G850, G850S, G850V, G850VS |
| PC-E200 series, PC-G813 | The one that fits the ROM (PC-E200, E220, G802) | PC-E200, E220, G801, G802, G811 |
| PC-G815 | PC-G815 | PC-G815 |

- Only the picture changes. What the machine does depends on the ROM.
- The key layout and legends of every PC-G850 series case are those of the PC-G850V. A PC-G813 ROM is shown in a PC-E200 series case.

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
- When the URL names a program on another site, a copy of the file is kept (the newest 20), and used when there is no connection. A URL with the program itself in it works even the first time.
- Home-screen icons work the same way. On an iPhone, the icon is set up separately from the browser, so open it from the icon once while online.
- Short URLs and sharing on X need a connection.
- If you do not open it for a long time, the browser may delete what it kept. Then open it again while online.

When there is a new version, "A new version is ready." appears. "Update" saves the RAM and reopens with the new version. With "Later", the new version starts after you close all the pages and open it again.

## Language

If the browser's language is Japanese, the emulator is in Japanese; otherwise English. Switch with "言語 / Language" at the top of "?". The choice is kept for next time. The URL can choose the language too ([`lang=`](#programs-in-the-url)).

Only the emulator's own words change. The legends on the machine and the text on its LCD do not (the PC-G850 series was sold in Japan, and the machine's words come from the ROM).

## Using your own ROM

Press the ROM button (the chip) at the top and choose a file with "Choose a ROM": the machine restarts with it.

<img src="images/en/rom.png" alt="The ROM window" width="560">

- ROMs of the PC-G850 series (PC-G850, G850S, G850V, G850VS), the PC-E200 series (PC-E200, E220, G801, G802, G811 ...), the PC-G813 and the PC-G815 work. Use a ROM dumped from your own machine (dumping tool: [RomDump in pc-g850_tools](https://github.com/litchi-gh/pc-g850_tools/tree/main/RomDump)).
- The file is the 16KB pages in order (for example 18 pages for the PC-G850, 22 for the PC-G850V and G850VS, 16 for the PC-G813 and G815). The 64-byte RAM image of g800 in front is also accepted. It is the same as for the Windows/Linux [PC-G850 emulator](https://github.com/litchi-gh/pc-g850_emulator_pockecom/blob/main/docs/manual/02_ROM.md).
- The model is told from the ROM's contents, and the picture of the machine changes with it ([Case](#case)). On the PC-E200 series, G813 and G815 the CPU runs at 4MHz and the LCD has 144×32 dots.
- On the PC-E220, some F keys of the PC go to other keys of the machine ([Keys](#keys)). `=` and `^` typed on the PC keyboard go to the right key of each model (`=` is SHIFT+L on the PC-E200 and E220).
- BASIC words of each model (such as `CSAVE` on the PC-E200 series) are read from that ROM's own table when BASIC files are loaded and saved.
- The ROM is stored in that device's browser and used from then on. It is never sent anywhere.
- "Start without a ROM" and "Start with the saved ROM" switch between the two. "Delete the saved ROM" removes it from the browser and goes back to no ROM.
- The URL can also run without a ROM while one stays saved ([`rom=builtin`](#programs-in-the-url)).

## What works without a ROM

BASIC and machine-code programs run. Instead of the machine's ROM, the emulator does the following itself.

- **BASIC**: typing, editing (the PRO mode list and the edit form) and running programs, calculations, the screen, graphics (`PSET`, `LINE`, `CIRCLE`, `PAINT`, `GPRINT` and so on), sound (`BEEP`), and statements such as `IF...THEN...ELSE...ENDIF`, `SWITCH`, `REPEAT` and `WHILE`.
- **Calls from machine code**: the published ROM entry points (showing characters, reading keys and so on). Write machine code with `POKE` or [load it from a file](#loading-a-program), and run it with `CALL` or `G` in the monitor.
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

- **Saving**: the RAM is saved in the browser every 10 seconds and when you leave the page, and you carry on from there next time. It is saved separately for each ROM (and for no ROM). With several tabs open, you carry on from the tab used last. With a program in the URL, nothing is saved.
- **Reset**: ⟲ at the top, or the RESET hole on the machine. The machine asks `MEMORY CLEAR O.K.? (Y/N)`: press N to keep the RAM, Y to clear it (as on the real machine). Without a ROM it does not ask, and clears the RAM.
- **Erase**: "Erase RAM and start afresh" at the bottom of "?". Everything in RAM (BASIC programs and so on) is lost, and the machine asks `MEMORY CLEAR O.K.?` as on its first start (without a ROM it does not ask, and starts with empty RAM). When the page was opened with a program in the URL, the saved RAM is not erased.

## Not in this version

- The 11-pin port (SIO, printer, cassette) is not connected.

The Windows/Linux [PC-G850 emulator](https://github.com/litchi-gh/pc-g850_emulator_pockecom) does these.

## Inside

| Where | What |
|---|---|
| `docs/` | The published page (the GitHub Pages source) |
| `docs/g850core.js`, `docs/g850core.wasm` | The emulation core (built from `native/`) |
| `docs/sw.js` | The Service Worker that keeps the files for offline use (its list is written by `tools/offline.mjs`) |
| `docs/js/` | Screen, keys, controllers, sound, recording, saving and so on (what each file does: [SOURCE.md](SOURCE.md), in Japanese) |
| `docs/js/builtin/` | The machine used without a ROM (BASIC and the ROM entry points, done in JavaScript) |
| `docs/samples/` | Sample programs (`HELLO.BAS`, used in the URL example) |
| `native/` | Source of the core (Z80 and the PC-G850 machine; the same as `src/native` of the Windows/Linux version, except the calls for the no-ROM machine, which only the web version has) |
| `tests/` | Tests |
| `tools/` | Core build, offline list, README pictures |
| `images/` | Pictures for this README (taken with `tools/screenshots.py`) |

## Build and tests

Building the core needs Emscripten.

```sh
tools/build.sh
```

Tests run with Node.js (18 or later). Tests that use a ROM take your ROM file (without it they are skipped; `boot` and `romload` also take a PC-E200 series, G813 or G815 ROM).

```sh
node tests/files.test.mjs
node tests/rom.test.mjs
node tests/afterimage.test.mjs
node tests/builtin.test.mjs
node tests/qr.test.mjs
node tests/keys.test.mjs
node tests/loader.test.mjs [ROMFILE]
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

GPL-2.0-or-later ([LICENSE](LICENSE)). The core includes code from superzazu/z80 (MIT) and g800 (BSD-2-Clause). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (in Japanese).

SHARP and PC-G850 are trademarks of their owners. This project is not affiliated with Sharp Corporation.
