# 第三者のコード

このプロジェクトのコードは GPL-2.0-or-later（[LICENSE](LICENSE)）。中に含む第三者のコードは次のとおり。

| もの | 場所 | ライセンス | 由来 |
|---|---|---|---|
| Z80 の CPU | native/z80.c・z80.h | MIT（native/z80-LICENSE.txt） | [superzazu/z80](https://github.com/superzazu/z80)（Copyright (c) 2019 Nicolas Allemand）。手を入れた所は native/z80-SOURCE.txt |
| PC-G850 の機種の部分（ポート・液晶・キー・割り込み・タイマ・ブザー） | native/g850.cpp・g850.h | BSD-2-Clause（g850.cpp の先頭に原文） | g800（Copyright 2011~2017 maruhiro）の Java 版を C++ に移したもの |
| Emscripten のランタイム、libc++・libc++abi、musl libc の一部 | docs/g850core.js・g850core.wasm | MIT / University of Illinois/NCSA（Emscripten）、Apache License v2.0 with LLVM Exceptions（libc++・libc++abi）、MIT（musl） | [Emscripten](https://emscripten.org) でビルドしたもの |

ROM イメージはシャープの著作物で、含めない。利用者が選んだ ROM は、その利用者のブラウザの中だけに保存し、どこにも送らない。
