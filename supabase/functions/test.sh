#!/usr/bin/env bash
#
# Edge Function마다 타입 검사와 테스트. Deno로 돈다 — 함수 런타임이 Deno라서.
#
# DENO_NO_PACKAGE_JSON: 없으면 Deno가 저장소 루트의 package.json·pnpm-workspace.yaml을 워크스페이스로
# 읽고, pnpm 설정을 package.json에 옮겨 적기까지 한다. 함수는 그 어느 것도 쓰지 않는다.
set -euo pipefail
export DENO_NO_PACKAGE_JSON=1

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for dir in "$HERE"/*/; do
  name="$(basename "$dir")"
  echo "── $name"
  (cd "$dir" && deno check --no-lock index.ts && deno test --no-lock --quiet)
done
