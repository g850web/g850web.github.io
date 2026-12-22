# PC-G850 Web Emulator PokeComG850Web

[日本語](README.md)

An emulator of the SHARP PC-G850 series pocket computers that runs in the browser, on PCs and phones.

**Site: <https://g850web.github.io/>**

- **Runs your own ROM.** PC-G850, G850S, G850V and G850VS ROMs work. No ROM is included. The ROM you choose is stored only in that device's browser and is never sent anywhere.
- **Four looks.** Independently of the ROM, choose the case colour and model name.
- **Keeps the RAM.** Saved every 10 seconds and when you leave the page, per ROM. Reopen the tab on the same device to carry on.
- **Phone friendly.** Tap the keys on the screen. In portrait, the case is shown in two parts.
- **Works offline** once opened.
- **Views:** whole case, two parts, screen only, and a game view (D-pad and four buttons).
- **Realistic afterimage.** Dots fade slowly, with values measured on a PC-G850VS.
- **Remappable keys** for the PC keyboard and game controllers.
- **Recording** of the screen and sound to a video.

## Getting started

1. Open the site: the ROM window appears. Choose your ROM file (16KB pages in a row; a 64-byte header in front is also accepted).
2. The page reloads and starts. With a new ROM it shows `MEMORY CLEAR O.K.? (Y/N)`: press `Y`.
3. The BASIC key (F1 on the PC keyboard) switches between RUN and PRO.

Use a ROM dumped from your own machine (dumping tool: [RomDump in pc-g850_tools](https://github.com/litchi-gh/pc-g850_tools/tree/main/RomDump)). The file format is the same as for the Windows/Linux [PC-G850 emulator](https://github.com/litchi-gh/pc-g850_emulator_pockecom/blob/main/docs/manual/02_ROM.md).

## Keys

Letters, digits and symbols can be typed on the PC keyboard as they are. Other keys (remappable):

| PC | Machine | PC | Machine |
|---|---|---|---|
| Esc | ON/BRK | F6 | CONST |
| F1 | BASIC | F7 | MDF |
| F2 | TEXT | F8 | KANA |
| F3, Home | CLS | F9 | CAPS |
| F4 | 2ndF | Insert | INS |
| F5 | ANS | Delete | SHIFT+INS (DEL) |
| Enter | ENTER | Backspace | BS |

The on-screen SHIFT stays down until the next key.

## Not in this version

- It does not run without a ROM.
- No loading or saving of program files, no programs in the URL, no sharing. BASIC programs can be typed in by pasting (Ctrl+V).
- The 11-pin port (SIO, printer, cassette) is not connected.
- PC-E200 series, PC-G813, G815 and other ROMs are not supported.

## Inside

- `docs/`: the published page. Plain JavaScript modules, no bundling.
- `native/`: the emulation core (Z80 and the PC-G850 machine). The same as `src/native` of the Windows/Linux version. `tools/build.sh` builds it into `docs/g850core.wasm`.
- The page parts (case drawing, LCD, sound, saving, views and so on) come from the PC-E500 Web emulator, adapted for the G850.

## Build and tests

```sh
tools/build.sh                 # build the core to wasm (needs Emscripten)
node tools/offline.mjs         # after changing docs/: regenerate the Service Worker file list
node tests/files.test.mjs      # how the page files fit together
node tests/afterimage.test.mjs # afterimage
node tests/boot.test.mjs ROMFILE   # boot, BASIC, state save and restore
uv run --no-project --with playwright python tests/saving_test.py ROMFILE   # hand-off between tabs (Chrome)
uv run --no-project --with playwright python tests/offline_test.py ROMFILE  # offline and updates (Chrome)
```

To open it locally, serve `docs/` (for example `python -m http.server -d docs`) and open `http://localhost:8000/`.

## License

GPL-2.0-or-later ([LICENSE](LICENSE)). Third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

SHARP and PC-G850 are trademarks of their owners. This project is not affiliated with Sharp Corporation.
