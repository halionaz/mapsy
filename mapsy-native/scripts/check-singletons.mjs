/**
 * 번들에 한 벌만 있어야 하는 패키지가 정말 한 벌인지, `expo export --source-maps`의 소스맵으로 본다.
 *
 * 둘이 되면 컨텍스트와 훅 상태가 사본마다 따로라 앱이 실행 중에 죽는다 — react-query가 둘이면
 * core의 `useQuery`가 이 앱의 `QueryClientProvider`를 못 봐 "No QueryClient set", React가
 * 둘이면 "Invalid hook call". typecheck·lint·test·export는 그 상태를 전부 통과한다.
 *
 * 막는 수단(`metro.config.js`의 리졸버, core와 앱의 React 버전 맞추기)이 아니라 결과를 본다.
 * 수단이 바뀌거나 빠져도 이 검사는 그대로 의미가 있다.
 *
 * pnpm은 같은 버전도 묶인 peer마다 다른 디렉토리에 풀어서, 사본은 "버전"이 아니라 "디렉토리"로
 * 센다 — `node_modules/.pnpm/<디렉토리>/node_modules/<패키지>/`.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SINGLETONS = ['react', 'react-native', '@tanstack/react-query', '@supabase/supabase-js']
const PLATFORMS = ['ios', 'android']

const root = dirname(dirname(fileURLToPath(import.meta.url)))

function fail(message) {
  console.error(`\n\x1b[31m\x1b[1m${message}\x1b[0m\n`)
  process.exit(1)
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const problems = []
for (const platform of PLATFORMS) {
  const dir = join(root, 'dist/_expo/static/js', platform)
  const maps = readdirSync(dir).filter((name) => name.endsWith('.map'))
  // 소스맵이 없으면 아무것도 세지 못한 것이다 — "볼 게 없어서 통과"가 되면 안 된다.
  if (maps.length === 0)
    fail(`${platform} 소스맵이 없습니다 — expo export에 --source-maps가 빠졌나요?`)

  const sources = maps.flatMap((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')).sources)

  for (const pkg of SINGLETONS) {
    const pattern = new RegExp(`node_modules/\\.pnpm/([^/]+)/node_modules/${escape(pkg)}/`)
    const copies = new Set(sources.map((source) => pattern.exec(source)?.[1]).filter(Boolean))
    if (copies.size === 0)
      problems.push(`  ${platform}: ${pkg} — 번들에 없음(검사가 패키지를 못 찾음)`)
    if (copies.size > 1)
      problems.push(`  ${platform}: ${pkg} — ${copies.size}벌\n    ${[...copies].join('\n    ')}`)
  }
}

if (problems.length > 0) {
  fail(
    `한 벌이어야 하는 패키지가 그렇지 않습니다.\n\n${problems.join('\n')}\n\n` +
      `  @mapsy/core에서 온 import가 core 자신의 사본으로 풀린 경우가 대부분입니다 — metro.config.js의\n` +
      `  리졸버와 core·앱의 React 버전을 보세요.`,
  )
}

console.log(`${PLATFORMS.join('·')} 번들 — ${SINGLETONS.join('·')} 모두 한 벌`)
