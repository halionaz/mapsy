const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')
const { withUnistylesConfig } = require('react-native-unistyles/metro')

/**
 * 앱 전체에 하나만 있어야 하는 패키지를, `@mapsy/core` 안에서 import해도 이 앱의 사본으로.
 *
 * core는 이것들을 peer로 받지만 pnpm은 core 자신의 devDependency로 풀어 둔다. pnpm은 같은
 * 버전도 묶인 React마다 다른 디렉토리에 두므로, core의 개발용 React가 이 앱과 어긋나면
 * react-query가 둘 들어간다(core를 19.2에 둔 채 이 리졸버를 끄고 내보낸 소스맵에서 확인함).
 * 컨텍스트도 사본마다 하나라, core의 `useQuery`가 이 앱의 `QueryClientProvider`를 보지 못해
 * "No QueryClient set"으로 죽는다. 지금은 core의 React를 이 앱과 같은 19.3.0에 정확히 고정해
 * 어긋나지 않지만, 이 리졸버는 그 고정이 풀리는 날을 위한 것이다.
 *
 * react·react-native는 Expo의 워크스페이스 해석(`autolinkingModuleResolution`, 모노레포에서
 * 기본으로 켜짐)이 이미 한 벌로 묶지만 목록에 함께 둔다 — 그 해석이 바뀌거나 꺼지는 날 React가
 * 둘이 되어 모든 훅이 "Invalid hook call"로 죽는다.
 *
 * 요청이 core에서 왔을 때만 출발점을 이 앱의 루트로 바꿔 다시 푼다. 그 다음부터는 앱의 사본
 * 안에서 풀리므로(react-query → react) 한 번의 치환으로 트리 전체가 맞는다. 목록 밖의 것은
 * 건드리지 않는다. 결과는 `pnpm build`의 `scripts/check-singletons.mjs`가 센다(README의 "싱글턴" 절).
 */
const SINGLETONS = ['react', 'react-native', '@tanstack/react-query', '@supabase/supabase-js']
const CORE_ROOT = path.resolve(__dirname, '../packages/core')
const APP_ORIGIN = path.join(__dirname, 'package.json')

const isSingleton = (moduleName) =>
  SINGLETONS.some((name) => moduleName === name || moduleName.startsWith(`${name}/`))

const config = getDefaultConfig(__dirname)
const upstream = config.resolver?.resolveRequest

const resolveSingletonsFromApp = (context, moduleName, platform) => {
  const fromCore = context.originModulePath.startsWith(`${CORE_ROOT}${path.sep}`)
  const target =
    fromCore && isSingleton(moduleName) ? { ...context, originModulePath: APP_ORIGIN } : context
  return (upstream ?? context.resolveRequest)(target, moduleName, platform)
}

// Unistyles가 바깥이다. 그것이 `react-native` import를 자기 컴포넌트로 바꿀지 원래
// 출발점으로 판단하고, 실제 해석은 위 함수에 넘긴다.
module.exports = withUnistylesConfig({
  ...config,
  resolver: { ...config.resolver, resolveRequest: resolveSingletonsFromApp },
})
