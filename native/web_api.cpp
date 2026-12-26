// SPDX-License-Identifier: GPL-2.0-or-later
// Web 版だけの呼び出し口：内蔵の本体（ROM を使わない本体。docs/js/builtin/）が使うもの。
// 画面・キー・BASIC の働きは JavaScript がまねる。CPU を動かすのは機械語のプログラムの間だけなので、
// JavaScript が RAM・表示 RAM・ポート・キーを直接読み書きできるようにする。
#include "g850.h"

#define API extern "C" __attribute__((visibility("default")))

using g850::Machine;

/// 本体の中の領域の先頭（wasm のメモリの番地）。0 RAM（32KB）、1 表示 RAM（166 × 9）。本体を捨てるまで変わらない。
API uint8_t *g850_view(Machine *m, int which) {
    if (!m) return nullptr;
    switch (which) {
    case 0: return m->ram();
    case 1: return m->vram();
    default: return nullptr;
    }
}
/// ポートを読む（CPU の IN と同じ）。
API int g850_io_in(Machine *m, int port) { return m ? m->io_in(port) : 0; }
/// ポートに書く（CPU の OUT と同じ）。
API void g850_io_out(Machine *m, int port, int value) { if (m) m->io_out(port, value); }
/// キーの行列 10 バイトと BREAK・SHIFT を out に 12 バイト書く。
API void g850_key_state(Machine *m, uint8_t *out) { if (m && out) m->key_state(out); }
/// 電源を切る。
API void g850_power_off(Machine *m) { if (m) m->power_off(); }
/// 割り込みを許す（1）・止める（0）。
API void g850_set_iff(Machine *m, int on) { if (m) m->set_iff(on != 0); }
