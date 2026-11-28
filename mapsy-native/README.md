# mapsy-native

mapsy의 iOS·Android 앱. Expo SDK 58(React Native 0.88) + Expo Router.

웹(`mapsy-frontend`)이 이미 있으므로 이 패키지는 웹 타깃을 내지 않는다 — `app.json`의
`platforms`가 iOS·Android뿐이다.

## 시작하기

```bash
# 저장소 루트에서
pnpm install

cp mapsy-native/.env.example mapsy-native/.env.local
# 웹과 같은 Supabase 프로젝트의 URL·publishable 키 — 접두사만 EXPO_PUBLIC_

pnpm dev:native      # Metro. 시뮬레이터는 i / a
```

**개발 빌드가 필요하다 — Expo Go로는 뜨지 않는다.** Unistyles(Nitro 모듈)가 Expo Go에 없는
네이티브 코드다. `npx expo run:ios`나 `eas build --profile development`로 만든 개발 클라이언트에서
연다. 로그인의 OAuth 리다이렉트(`mapsy://`)도 개발 빌드의 스킴에서만 앱으로 돌아온다.

`.env.local` 없이도 앱은 뜬다 — 웹과 같은 **미리보기 모드**다. 쿼리가 꺼지고 화면에 안내가
붙으며, 로그인 없이 모든 화면에 닿는다.

**Supabase 대시보드에서 한 번 해야 하는 것.** Authentication → URL Configuration →
Redirect URLs에 `mapsy://**`를 더한다. 없으면 Google 로그인 뒤 Supabase가 앱의 콜백
(`mapsy://auth-callback`)을 거부하고 Site URL(웹)로 보낸다. 코드로 할 수 없는 설정이라
여기 적는다.

**개발 빌드.** 번들 ID는 `com.halion.mapsy`(iOS·Android 같음)이다 — 스토어에 한 번 올라가면 못
바꾸므로 고치지 않는다. Unistyles와 OAuth 때문에 Expo Go로는 안 뜨고 개발 빌드가 필요하다.

- **iOS 시뮬레이터, 로컬** — Xcode를 깔고 `pnpm expo run:ios`. 계정이 필요 없다.
- **iOS 시뮬레이터, 클라우드** — `npx eas-cli@latest build --profile development-simulator --platform ios`
  로 받은 앱을 시뮬레이터에 끌어다 놓는다. 이것도 Apple 계정이 필요 없다.
- **실기기** — iPhone은 Apple Developer 계정과 기기 등록이 필요하고(`--profile development`),
  Android는 같은 프로필로 받은 APK를 바로 깔면 된다.

한 번 깔고 나면 JS 변경은 `pnpm dev:native`(Metro)에 붙어 바로 반영되고, 네이티브 모듈을 더할 때만
다시 빌드한다. 개발 빌드의 JS는 로컬 Metro가 주므로 `.env.local`을 그대로 읽는다. preview·production
빌드는 EAS 서버에서 번들을 만들어 `.env.local`(gitignore됨)이 없으므로, 그때는 `eas env`에
`EXPO_PUBLIC_*`를 넣어야 한다.

**의존성은 `pnpm expo install <pkg>`로 더한다.** `pnpm add`는 SDK와 맞는 버전을 고르지 않는다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `pnpm start` | Metro 개발 서버 |
| `pnpm lint` | oxlint + 네이티브 의존성이 SDK 58 고정 버전인지 검사(`expo install --check`) — 아래 참고 |
| `pnpm typecheck` | 라우트 타입을 만든 뒤 `tsc --noEmit` — 아래 참고 |
| `pnpm build` | `expo export`로 iOS·Android 번들 생성 — CI가 번들링이 깨지지 않았는지 보는 자리 |
| `pnpm test` | vitest — 플랫폼과 무관한 순수 로직만(지금은 OAuth 콜백 해석) |

`test`가 jest-expo가 아니라 vitest인 것은 테스트하는 것이 컴포넌트가 아니라 순수 TS라서다.
core·웹과 같은 러너다. 컴포넌트 테스트가 필요해지면 그때 jest-expo를 붙인다.

**lint가 `expo install --check`를 같이 도는 이유.** 네이티브 모듈은 SDK가 고른 버전이어야
하는데, `pnpm add`·`pnpm update`로 올라가면 JS 검사는 전부 통과하고 네이티브 빌드만 지원하지
않는 조합이 된다. 그걸 잡는 건 이 명령과 `expo-doctor`뿐이라 CI가 도는 lint에 붙였다.
`CI=1`은 터미널에서 "Fix dependencies? (Y/n)"을 묻지 않게 한다 — 묻게 두면 Enter 한 번에
lint가 `pnpm add`로 버전을 바꿔 쓰고 통과한다.

**기준은 설치된 `expo`의 고정표다(`EXPO_OFFLINE=1`) — Expo API가 아니다.** 온라인 모드는
Expo 서버의 권장 목록과 비교하는데, 그 목록은 SDK 58 패치가 나올 때마다 올라가서 레포가
그대로여도 모든 PR의 lint가 빨개지고, DNS가 안 될 때는 조용히 오프라인으로 떨어져 통과한다.
같은 커밋이 같은 결과를 내는 쪽을 골랐다. "offline-mode에서는 신뢰도가 낮다"는 경고가 한 줄
찍히는 것은 그 때문이고 무시해도 된다. Expo의 새 권장 버전은 SDK를 올릴 때
`pnpm expo install --fix`로 따라간다.

고정표에는 `typescript`·`@types/react`가 없어서 이 검사는 둘을 보지 않는다. 그중 실제로 위험한
"타입이 런타임보다 앞서는 것"은 루트의 `pnpm check:react-types`가 막는다 — 패키지마다 설치된
`react`와 `@types/react`의 major.minor가 같은지 본다. `typescript` 버전은 검사하지 않는다.

**`tsconfig.json`의 `paths`에 `react`가 있는 이유.** expo-router·react-native-screens 같은
패키지는 자기 옆에 `@types/react`가 없어서, TypeScript가 그 패키지들의 `import 'react'`를 pnpm이
숨겨 끌어올린 폴더에서 찾는다. 거기엔 웹의 19.2가 있어서 네이티브 typecheck에 `@types/react`가
두 벌(19.3.3·19.2.18) 섞여 들어갔다. `paths`로 이 패키지의 것 하나로 고정한다.

**대상이 `.d.ts`인 것이 중요하다.** Expo의 Metro도 tsconfig `paths`를 따른다. 디렉토리
(`./node_modules/@types/react`)를 가리키면 앱 코드의 `import { useState } from 'react'`를 Metro가
JS가 없는 타입 패키지로 풀어 번들이 깨진다(재현함). Metro의 리졸버는 `.d.ts`로 끝나는 대상을
건너뛰므로 TypeScript만 이 설정을 쓴다. 주석으로 못 적는 건 `customize`가 이 파일을 다시 쓸 때
주석을 지우기 때문이다.

**typecheck가 `expo customize tsconfig.json`을 먼저 부르는 이유.** typed routes의 타입
(`.expo/types/router.d.ts`)은 gitignore된 생성물이고, 원래는 `expo start`만 만든다. 그대로
`tsc`만 돌리면 깨끗한 CI에서는 없는 경로로 가는 `<Link href>`가 통과하고, 개발 서버를 한 번
띄운 노트북에서만 실패한다. `customize`는 `tsconfig.json`이 `extends`와 두 `include` 항목
(`.expo/types`, `expo-env.d.ts`)을 갖추고 있으면 건드리지 않고 타입만 만든다. 빠져 있으면 다시
써 넣고 주석도 지운다 — 그때 CI는 고쳐진 사본을 검사하므로, typecheck 뒤 `tsconfig.json`이
바뀌어 있으면 그 변경을 커밋한다. 같은 이유로 `mapsy-native/.gitignore`가 하나 있다 — 루트 `.gitignore` 머리말 참고.

## 구조

```
index.ts              진입점 — Unistyles 설정을 expo-router/entry보다 먼저 싣는다
metro.config.js       Unistyles + core에서 온 싱글턴 해석 (아래)
src/
├── app/              라우트 — _layout(프로바이더·인증 게이트), login, index(옷장), items/[id]
├── auth/             Google 로그인·로그아웃, OAuth 콜백 해석
├── wardrobe/         격자와 카드
├── item-detail/      사진 페이저, 정보 목록
├── lib/              Supabase 등록, AppState 신호, Web Crypto 채우기
├── theme/            Unistyles 테마 — `@mapsy/core/tokens`에서 짓는다
└── ui/               공용 — SquarePhoto, Button, EmptyState …
```

화면은 웹과 같은 core 훅(`useWardrobe`·`useWears`·`useItemPhotos`·`useSession`)을 읽는다.
지금은 **읽기만** 한다 — 로그아웃 말고는 쓰기가 없다. 등록·편집·삭제·착용 기록·검색·필터는
다음 브랜치다.

**스타일은 Unistyles 3.** 테마의 값은 웹의 Panda와 같은 `@mapsy/core/tokens`에서 오고, 다크
모드는 OS를 따른다(`adaptiveThemes`). `StyleSheet.create`가 든 파일이 import되기 전에
`StyleSheet.configure`가 돌아야 해서 `package.json`의 `main`이 `expo-router/entry`가 아니라
`index.ts`다. Metro 통합(`withUnistylesConfig`)을 쓰고 babel 플러그인은 쓰지 않는다 — 3.9부터
폐기 예정이다.

**사진은 expo-image이고, 캐시 키가 서명 URL이 아니라 스토리지 경로다**(`ui/SquarePhoto.tsx`).
웹이 서비스워커 캐시 키에서 토큰을 떼는 것과 같은 이유다(PRD §7) — 네 시간마다 재서명되는
URL을 키로 잡으면 재서명 한 번에 사진 전부를 다시 받는다. 로그아웃이 그 캐시를 비운다.

**로그인은 시스템 브라우저로 왕복하는 OAuth다**(`auth/signIn.ts`). supabase-js의 PKCE로 코드를
받아 `exchangeCodeForSession`으로 바꾼다. Hermes에 Web Crypto가 없어 auth-js가 PKCE를
`plain`·`Math.random`으로 낮추므로 `lib/webCrypto.ts`가 expo-crypto로 그 두 함수를 채운다.
세션은 `expo-sqlite/localStorage`에 남고, 토큰 자동 갱신은 앱이 앞에 있을 때만 돈다(Supabase의
Expo 가이드 그대로). **네이티브 계정 선택기로 바꾸는 것이 급하다**(MAPSY-30) — 번들 ID로 만드는
Google Cloud의 iOS·Android 클라이언트 ID가 남았다. 할 일은 `auth/signIn.ts`의 TODO에.

## Metro 리졸버 — core에서 온 싱글턴

`@mapsy/core`는 `react`·`@tanstack/react-query`·`@supabase/supabase-js`를 peer로 받지만,
pnpm은 core 안의 import를 core 자신의 devDependency로 푼다. 그 react는 웹을 따라 19.2.8이고
react-query는 그 react에 묶인 별도 디렉토리다. 그대로면 번들에 react-query가 둘 들어가고,
core의 `useQuery`가 이 앱의 `QueryClientProvider`를 보지 못한다. `metro.config.js`가 core에서
온 이 넷(+`react-native`)의 요청만 앱의 루트에서 다시 푼다. react·react-native는 Expo의
워크스페이스 해석(`autolinkingModuleResolution`, 모노레포에서 기본으로 켜짐)도 묶지만, 그 해석이
바뀌거나 꺼져도 React가 둘이 되지 않도록 목록에 함께 둔다.

확인하는 법 — 소스맵에서 패키지 디렉토리를 센다. 각각 한 벌이고 react는 19.3.0이어야 한다.

```bash
npx expo export --platform ios --platform android --source-maps
node -e '
const fs = require("fs"), dir = "dist/_expo/static/js"
for (const p of fs.readdirSync(dir)) for (const f of fs.readdirSync(`${dir}/${p}`)) {
  if (!f.endsWith(".map")) continue
  const { sources } = JSON.parse(fs.readFileSync(`${dir}/${p}/${f}`))
  for (const name of ["react", "react-native", "@tanstack/react-query", "@supabase/supabase-js"]) {
    const copies = new Set(sources.flatMap((s) => s.match(new RegExp(`[^/]+/node_modules/${name}/`)) ?? []))
    console.log(p, name, [...copies])
  }
}'
```

리졸버를 끄고 같은 것을 돌리면 react-query가 `_react@19.2.8`·`_react@19.3.0` 두 벌로 나온다.

**타입은 따로 고정하지 않았다.** tsc에도 react-query 선언이 두 벌(core 쪽·앱 쪽) 실리지만,
`react`가 `paths`로 이 패키지의 `@types/react` 하나에 묶여 있어 둘은 같은 버전의 같은 글자이고,
명목적으로 비교되는 클래스(`QueryClient`)는 둘이 함께 쓰는 `@tanstack/query-core` 한 벌에 있다.
supabase-js는 디렉토리부터 하나다. core의 `QueryClient`·`SupabaseClient`를 받는 함수에 앱의 것을
넘기는 탐침으로 확인했다. 둘 중 하나에 private 멤버가 든 클래스가 생기면 `react`처럼 `.d.ts`
대상의 `paths`로 묶는다.

**`expo-doctor`의 중복 검사 하나가 실패한다** — "Found duplicates for react: 19.3.0
(node_modules/react), 19.2.8 (../packages/core/node_modules/react)". autolinking이 core의
peer `react`를 core 위치에서 풀어 core의 devDependency를 보기 때문이다. 번들에 들어가는 것은
위 소스맵대로 한 벌이고 react는 네이티브 모듈도 아니다. 없애려면 core의 react를 선택 peer로
속이거나 core의 dev react를 네이티브에 맞춰야 하는데, 앞은 거짓이고 뒤는 웹 번들에 React를 둘
넣는다. 그래서 그대로 두었다. CI는 expo-doctor를 돌리지 않는다.

## SDK 고정표 밖의 의존성

`react-native-unistyles`·`react-native-nitro-modules`·`react-native-url-polyfill`은 Expo SDK의
고정표에 없어서 `expo install`이 버전을 고르지 않고 `expo install --check`도 보지 않는다. 그래서
`^` 없이 정확히 박았다(`pnpm add -E`). 올릴 때는 [Unistyles의 호환 표](https://github.com/jpudysz/react-native-unistyles#installation)에서
Unistyles 버전이 요구하는 Nitro 최소 버전을 함께 본다 — 지금 3.9.0은 Nitro 0.37.1 이상이다.
앞의 둘은 네이티브 코드라 바뀌면 새 개발 빌드가 필요하다(`runtimeVersion`의 fingerprint도 바뀐다).

## 네이티브 디렉토리

`ios/`·`android/`는 커밋하지 않는다. `npx expo prebuild`가 `app.json`과 config plugin에서
만드는 생성물이다(CNG). 네이티브 설정은 거기서 바꾼다.

## 배포 — 스토어 재배포 없는 업데이트(EAS Update)

**JS와 에셋만 바뀐 것은 OTA로 내보내고, 네이티브가 바뀐 것만 빌드해 스토어에 올린다.** 화면·
로직·스타일·문구는 전부 JS라 `eas update` 한 번이면 설치된 앱이 다음 실행 때 받는다. 네이티브
모듈을 더하거나 SDK를 올리거나 `app.json`의 네이티브 설정(권한·아이콘·스플래시·번들 ID)을 바꾸면
새 빌드가 필요하다.

**`runtimeVersion`이 `fingerprint`인 이유.** 업데이트는 같은 런타임 버전의 빌드에만 내려간다.
fingerprint는 네이티브 쪽(네이티브 의존성·config plugin·네이티브 설정)의 해시라서, 네이티브가
바뀌면 런타임 버전도 저절로 바뀐다. 그래서 네이티브가 없는 빌드에 그걸 요구하는 JS가 내려가는
일 — OTA로 앱이 깨지는 가장 흔한 경로 — 이 구조적으로 막힌다. `appVersion`은 사람이 버전을
올리는 걸 기억해야 해서 버렸다.

EAS 프로젝트는 `@halion/mapsy`([expo.dev](https://expo.dev/accounts/halion/projects/mapsy))이고,
`app.json`의 `extra.eas.projectId`·`updates.url`이 그것을 가리킨다.

채널은 `eas.json`의 빌드 프로필마다 하나다 — `development`(개발 클라이언트), `preview`(내부 배포),
`production`(스토어). 빌드는 자기 채널의 업데이트만 받는다.

```bash
# mapsy-native/에서
npx eas-cli@latest build --profile production --platform ios     # 네이티브가 바뀌었을 때만
npx eas-cli@latest update --channel production --environment production --message "…"  # 그 외 전부
npx eas-cli@latest fingerprint:compare                           # 이번 변경에 빌드가 필요한지 확인
```

**`update`에서 `--environment`를 빼면 안 된다.** eas-cli는 이 플래그가 있을 때만 EAS의 환경변수를
읽는다(프롬프트에서 고른 환경은 기록용일 뿐이다). 빼면 번들이 그 기계의 `.env.local`을 읽는다 —
있으면 그것이 가리키는 프로젝트가 실리고, CI처럼 없으면 `EXPO_PUBLIC_SUPABASE_*`가 빠진 번들이 된다.
어느 쪽이든 네이티브는 그대로라 fingerprint가 같아 설치된 앱이 전부 받고, 후자면 모두 미리보기
모드로 떨어진다. 값은 `eas env`의 preview·production에 넣어 두었다(`eas env:list`로 확인).

**첫 스토어 빌드는 Apple Developer 계정 연동이 있어야 한다.** OTA는 `expo-updates`가 든 빌드에만
내려가므로, 그 빌드가 나가기 전까지는 보낼 곳이 없다.

## 아직 없는 것

- **쓰기 전부** — 등록·편집·삭제·즐겨찾기 토글·착용 기록·검색·필터. 다음 브랜치.
- **네이티브 Google 계정 선택기** — 위 로그인 절. 지금은 시스템 브라우저다.
- **실기기·Android에서 돌려본 적이 없다.** iOS 시뮬레이터(Xcode 27.2, iPhone 18 Pro)의 개발
  빌드에서는 로그인 왕복, 옷장 그리드, 상세, 사진 캐시, 다크 모드, 로그아웃을 확인했다.

- **아이콘·스플래시.** Expo 템플릿 기본값 그대로다.
- **`react-dom`이 웹의 19.2.8로 깔려 있다.** expo·expo-router의 선택 peer라 pnpm이 워크스페이스에
  있는 웹의 것을 집었고, 네이티브의 `react`는 19.3.0이다. 두 번들 어디에도 안 들어가서 지금은
  무해하지만, `'use dom'` 컴포넌트를 쓰게 되면 `react-dom`을 `react`와 같은 버전으로 직접
  의존해야 한다 — React는 둘의 버전이 다르면 로드 때 거부한다.
