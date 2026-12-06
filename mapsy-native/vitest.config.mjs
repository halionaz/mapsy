import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// `.mjs`인 것은 타입 검사에 들지 않게다 — `vitest/config`의 타입이 DOM 라이브러리를 끌고 와, core의
// 사진 본문 타입(`writeApi.ts`)이 DOM의 `File`로 풀려 깨진다.
//
// 앱 코드가 쓰는 `@/` 별칭(tsconfig `paths`)을 테스트에서도 — 순수 모듈만이 아니라 그것을 쓰는
// 라우트 파일(`+native-intent`)도 시험할 수 있게.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
