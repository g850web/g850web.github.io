#!/usr/bin/env bash
# Builds the emulation core (native/*) into docs/g850core.js + docs/g850core.wasm.
# Needs Emscripten (emsdk). Run from anywhere: tools/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v emcc >/dev/null 2>&1; then
  if [ -f "$HOME/emsdk/emsdk_env.sh" ]; then source "$HOME/emsdk/emsdk_env.sh" >/dev/null 2>&1; fi
fi
command -v emcc >/dev/null 2>&1 || { echo "emcc not found: install emsdk (https://emscripten.org)" >&2; exit 1; }

exports='_malloc,_free,_g850_create,_g850_destroy,_g850_reset,_g850_run,_g850_cycles,'
exports+='_g850_key,_g850_release_keys,_g850_pixels,_g850_pixels_duty,_g850_pixels_scan,'
exports+='_g850_symbols,_g850_audio,_g850_dump,_g850_write,_g850_state_size,_g850_save,_g850_load,'
exports+='_g850_reg,_g850_set_reg,_g850_status,_g850_debug_breakpoints,_g850_debug_run,'
exports+='_g850_view,_g850_io_in,_g850_io_out,_g850_key_state,_g850_power_off,_g850_set_iff'

out="$here/docs"
emcc -O3 -flto -c "$here/native/z80.c" -o /tmp/g850_z80.o
em++ -O3 -std=c++20 -flto \
  "$here/native/g850.cpp" "$here/native/api.cpp" "$here/native/web_api.cpp" /tmp/g850_z80.o \
  -o "$out/g850core.js" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createG850 -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=16777216 -sFILESYSTEM=0 \
  -sEXPORTED_FUNCTIONS="$exports" -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP16
ls -l "$out/g850core.js" "$out/g850core.wasm"
