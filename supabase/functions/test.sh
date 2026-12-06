#!/usr/bin/env bash
#
# Edge Function마다 타입 검사와 테스트. Deno로 돈다 — 함수 런타임이 Deno라서.
# `_`로 시작하는 디렉토리는 함수가 아니라 함수들이 나눠 쓰는 코드라 테스트만 돈다.
# 함수의 `eval/`(배포되지 않는 평가 러너)도 타입 검사는 한다 — 운영 코드를 그대로 부르니 같이 깨져야 한다.
#
# DENO_NO_PACKAGE_JSON: 없으면 Deno가 저장소 루트의 package.json·pnpm-workspace.yaml을 워크스페이스로
# 읽고, pnpm 설정을 package.json에 옮겨 적기까지 한다. 함수는 그 어느 것도 쓰지 않는다.
set -euo pipefail
export DENO_NO_PACKAGE_JSON=1

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for dir in "$HERE"/*/; do
  name="$(basename "$dir")"
  echo "── $name"
  if [[ "$name" == _* ]]; then
    (cd "$dir" && deno test --no-lock --quiet)
  else
    # 운영 코드(index.ts)는 확장자 없는 import 없이 검사한다. 테스트와 eval은 core를 부르느라
    # sloppy-imports가 필요하다 — 배포 설정(deno.json)에는 두지 않는다.
    # 읽기는 함수 디렉토리 안만 — 테스트가 평가 세트의 실제 페이지로 core↔서버 경계를 본다.
    (cd "$dir" &&
      deno check --no-lock index.ts &&
      { ! ls eval/*.ts >/dev/null 2>&1 || deno check --no-lock --unstable-sloppy-imports eval/*.ts; } &&
      deno test --no-lock --quiet --unstable-sloppy-imports --allow-read=.)
  fi
done
