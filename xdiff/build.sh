#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

clang --target=wasm32 -mbulk-memory -O2 -flto -std=gnu11 -ffreestanding -nostdlib \
  -Wall -I. -Ivendor \
  -Wl,--no-entry -Wl,--strip-all -Wl,--lto-O2 -Wl,-z,stack-size=65536 \
  -o ../src/lib/diff/xdiff.wasm \
  bridge.c libc.c vendor/{xdiffi,xprepare,xutils,xpatience,xhistogram,xemit}.c

wc -c ../src/lib/diff/xdiff.wasm
