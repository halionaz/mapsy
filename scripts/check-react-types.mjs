/**
 * 워크스페이스 가드: 패키지마다 설치된 React 런타임과 그 타입이 같은 major.minor인지 본다.
 *
 * 타입이 런타임보다 앞서면 typecheck는 통과하고 런타임에서 `undefined`가 된다. @types/react
 * 19.3은 ViewTransition·addTransitionType을 정식 export로 올렸는데, react 19.2.8에는 둘이 없다.
 * 웹(react 19.2)과 네이티브(react 19.3, Expo가 고름)가 한 락파일에 있어서 `pnpm dedupe`·
 * `pnpm -r update` 한 번에 한쪽 타입만 다른 쪽 버전으로 끌려간다.
 *
 * 범위 문자열이 아니라 **설치된 버전**을 본다. 어긋남은 `^`·`~`가 아니라 락파일이 실제로 고른
 * 것에서 생긴다. Expo의 온라인 권장 목록과 비교하지 않는 이유는 그 목록이 Expo 서버에서 움직여서
 * 레포가 그대로여도 결과가 바뀌기 때문이다 — 같은 커밋은 같은 결과를 내야 한다.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const PAIRS = [
  ['react', '@types/react'],
  ['react-dom', '@types/react-dom'],
]

const RED = '\x1b[31m'
const BOLD = '\x1b[1m'
const RESET = '\x1b[0m'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

function fail(message) {
  console.error(`\n${RED}${BOLD}${message}${RESET}\n`)
  process.exit(1)
}

const majorMinor = (version) => version.split('.').slice(0, 2).join('.')

const packages = JSON.parse(
  execFileSync('pnpm', ['ls', '-r', '--depth', '-1', '--json'], { cwd: root, encoding: 'utf8' }),
).filter((p) => p.path !== root)

const gaps = []
let checked = 0
for (const p of packages) {
  const manifest = JSON.parse(readFileSync(join(p.path, 'package.json'), 'utf8'))
  // peer도 본다 — packages/core 같은 라이브러리는 react를 peer로, @types/react를 dev로 둔다.
  const declared = {
    ...manifest.peerDependencies,
    ...manifest.dependencies,
    ...manifest.devDependencies,
  }
  const require = createRequire(join(p.path, 'package.json'))
  const installed = (name) => require(`${name}/package.json`).version

  for (const [runtime, types] of PAIRS) {
    // 런타임을 직접 선언한 패키지만 본다. 네이티브의 react-dom은 선택 peer로 깔렸을 뿐 쓰지 않는다.
    if (!declared[runtime]) continue
    checked++
    // 타입을 빼면 이 쌍이 조용히 빠진다. 네이티브는 typecheck의 expo customize가 그걸 CI에서
    // 몰래 다시 깔아 초록이 되므로, 여기서 막는다.
    if (!declared[types]) {
      gaps.push(`  ${relative(root, p.path)}: ${runtime}를 쓰는데 ${types}를 선언하지 않음`)
      continue
    }
    const [r, t] = [installed(runtime), installed(types)]
    if (majorMinor(r) !== majorMinor(t)) {
      gaps.push(`  ${relative(root, p.path)}: ${runtime}@${r} ↔ ${types}@${t}`)
    }
  }
}

// 하나도 못 봤다면 패키지나 선언을 잘못 읽은 것이다. 그대로 두면 "볼 게 없어서 통과"가 된다.
if (checked === 0) fail('React 런타임·타입 쌍을 하나도 찾지 못했습니다.')

if (gaps.length > 0) {
  fail(
    `React 런타임과 타입의 major.minor가 다릅니다.\n\n${gaps.join('\n')}\n\n` +
      `  타입이 런타임보다 앞서면 없는 API가 typecheck를 통과합니다. 같은 major.minor로\n` +
      `  맞추세요 — 네이티브는 pnpm expo install, 웹은 두 범위를 함께 고칩니다.`,
  )
}

console.log(`React 런타임·타입 ${checked}쌍 — 모두 같은 major.minor`)
