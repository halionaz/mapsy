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
바꾸므로 고치지 않는다. iOS 공유 확장의 번들 ID `com.halion.mapsy.expo-sharing-extension`과 App
Group `group.com.halion.mapsy`도 같다(`app.json`의 expo-sharing). 실기기·스토어 빌드에는 Apple
Developer에 그 App Group이 등록돼 있어야 한다 — EAS Build는 알아서 만든다. Unistyles와 OAuth 때문에 Expo Go로는 안 뜨고 개발 빌드가 필요하다.

- **iOS 시뮬레이터, 로컬** — Xcode를 깔고 `pnpm expo run:ios`. 계정이 필요 없다.
- **iOS 시뮬레이터, 클라우드** — `npx eas-cli@latest build --profile development-simulator --platform ios`
  로 받은 앱을 시뮬레이터에 끌어다 놓는다. 이것도 Apple 계정이 필요 없다.
- **실기기** — iPhone은 Apple Developer 계정과 기기 등록이 필요하고(`--profile development`),
  Android는 같은 프로필로 받은 APK를 바로 깔면 된다.

한 번 깔고 나면 JS 변경은 `pnpm dev:native`(Metro)에 붙어 바로 반영되고, 네이티브 모듈을 더할 때만
다시 빌드한다. config plugin·엔타이틀먼트·`app.json`의 네이티브 설정이 바뀌었으면 먼저
`npx expo prebuild --clean -p ios`로 `ios/`를 다시 만든다 — `expo run:ios`는 `ios/`가 이미 있으면
prebuild를 건너뛰어, 예를 들어 Apple 로그인 엔타이틀먼트 없이 빌드된다. 개발 빌드의 JS는 로컬 Metro가 주므로 `.env.local`을 그대로 읽는다. preview·production
빌드는 EAS 서버에서 번들을 만들어 `.env.local`(gitignore됨)이 없으므로, 그때는 `eas env`에
`EXPO_PUBLIC_*`를 넣어야 한다.

**의존성은 `pnpm expo install <pkg>`로 더한다.** `pnpm add`는 SDK와 맞는 버전을 고르지 않는다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `pnpm start` | Metro 개발 서버 |
| `pnpm lint` | oxlint + 네이티브 의존성이 SDK 58 고정 버전인지 검사(`expo install --check`) — 아래 참고 |
| `pnpm typecheck` | 라우트 타입을 만든 뒤 `tsc --noEmit` — 아래 참고 |
| `pnpm build` | `expo export`로 iOS·Android 번들을 만들고 싱글턴이 한 벌인지 센다 — 아래 참고 |
| `pnpm test` | vitest — 순수 로직만(OAuth 콜백 해석·콜백 수신함·로그인 판단·세션 암호화·공유 링크·링크 등록 수신함). 네이티브 모듈은 목으로 |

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
├── app/              라우트 — _layout(프로바이더·인증 게이트), login, index(옷장), settings,
│                     items/new, items/import(링크로 등록), items/[id]/index(상세), items/[id]/edit,
│                     +native-intent(딥링크·공유 거르기)
├── auth/             Google·Apple 로그인, 로그아웃, OAuth 콜백 해석
├── wardrobe/         격자, 카드, 업로드 중 카드, 검색·칩·필터 시트, 아래에 떠 있는 줄(옷 등록 · 기록하기 · 고르는 중)
├── item-detail/      사진 페이저, 정보 목록
├── item-form/        등록·편집 폼, 사진 고르기·만들기, 끌어서 순서 바꾸기
├── product-import/   쇼핑몰 링크로 등록 — 폼의 링크 칸, 공유 시트로 받은 링크, 사진 받기, 폼에 넘기는 수신함
├── lib/              Supabase 등록, 쿼리 클라이언트, 세션 암호화 저장소, AppState 신호, Web Crypto 채우기
├── theme/            Unistyles 테마 — `@mapsy/core/tokens`에서 짓는다
└── ui/               공용 — SquarePhoto, Button, EmptyState …
```

화면은 웹과 같은 core 훅(`useWardrobe`·`useWears`·`useItemPhotos`·`useSession`)을 읽고, 쓰기도
웹과 같은 core 훅이다 — 착용 기록 고르기(`useWearSelection`), 오늘 입었어요(`useToggleWear`),
즐겨찾기·처분(`useSetFavorite`·`useSetStatus`), 삭제(`useDeleteItem`), 등록·편집
(`useCreateItem`·`useUpdateItem`, 업로드 대기열). 무엇을 낼 수 있는지와 실패하면 어떻게 되는지는
core가 정하고, 화면은 알리는 방법만 고른다(웹은 토스트, 여기는 알림창).

**사진은 여기서 만든다**(`item-form/photo.ts`). expo-image-picker로 고르거나 찍고,
expo-image-manipulator로 웹과 같은 두 벌을 만든다 — 긴 변 1280px WebP와 가운데 정사각 400px WebP.
iOS의 WebP 인코딩은 그 모듈이 SDWebImageWebPCoder로 한다. 결과는 파일 바이트(`ArrayBuffer`)로 core의
`UploadablePhoto`가 되고, 올리는 것은 웹과 같은 core 코드다. 사진 순서는 길게 눌러 끈다
(gesture-handler 3의 `usePanGesture` + reanimated). 화면 읽기 사용자에게는 같은 일을 하는 접근성
동작(대표로·앞으로·뒤로·빼기)이 있다.

**쇼핑몰 링크로 등록한다**(`app/items/import.tsx`). 등록 폼 맨 위의 링크 칸이나 다른 앱의 공유
시트(expo-sharing)로 들어온 상품 페이지를 앱 안의 웹뷰(react-native-webview, 시크릿 모드)로
열고, 다 뜨면 저절로 읽어 바로 폼으로 간다 — 서버가 아니라 기기에서 여는 이유는
`@mapsy/core/product-import`. 저절로 읽지 못하면(로그인 벽, 목록 페이지) 버튼을 내고 사용자가 넘긴 뒤
누른다. 규칙으로 읽고 서버의 판단(`import-product`)을 얹은 뒤, 고른 사진을 받아 위와 같은 두 벌로
만들어 폼을 채운다. 판단을 받지 못하면(하루 상한 30번, 서버 실패) 저절로 넘기지 않고 버튼을 낸다 —
사람이 상품 페이지임을 보고 누르면 규칙의 것으로 채우고 사진은 첫 장만, 하루 상한이면 폼에 그 이유를
알린다. 다른 링크 화면이 위에 쌓이면 가려진 화면은 멈추고 버튼으로 넘어간다. 상품 주소는 옷과 함께 저장되고(`source_url`), 상세의 구매처가
그 페이지로 가는 링크가 된다.
공유를 받는 쪽은 expo-sharing의 실험 기능이다.

검색·필터는 웹과 같은 core `wardrobe-filter`를 쓰고, 필터 시트는 옷장 화면의 상태라 라우트가 아니라
`Modal`이다(`wardrobe/FilterSheet.tsx`). 설정 화면에 계정·처분한 옷·로그아웃이 있다.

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
세션은 `expo-sqlite/localStorage`에 AES-GCM 암호문으로 남고(열쇠는 Keychain에 이 기기 전용 — 평문이면
갱신 토큰이 iCloud 백업에 실린다, `lib/encryptedStorage.ts`), 토큰 자동 갱신은 앱이 앞에 있을 때만 돈다(Supabase의
Expo 가이드 그대로). **네이티브 계정 선택기로 바꾸는 것이 급하다**(MAPSY-30) — 번들 ID로 만드는
Google Cloud의 iOS·Android 클라이언트 ID가 남았다. 할 일은 `auth/signIn.ts`의 TODO에.

**iOS에는 Apple로 로그인이 함께 있다**(App Review 4.8). expo-apple-authentication의 시스템 시트에서
ID 토큰을 받아 `signInWithIdToken`으로 바꾼다 — 브라우저를 거치지 않는다. nonce는 Apple에 해시를,
Supabase에 원문을 준다. Apple은 이름을 첫 로그인에만 주므로 그때 사용자 메타데이터에 적는다. Supabase 쪽
설정은 `supabase/README.md`의 Apple 로그인 절이고, 유료 Apple Developer 계정이 있어야 끝까지 돈다.

## 싱글턴 — core에서 온 react·react-query·supabase-js

`@mapsy/core`는 이것들을 peer로 받지만 pnpm은 core 안의 import를 core 자신의 devDependency로 푼다.
pnpm은 같은 버전도 묶인 React마다 다른 디렉토리에 두므로, core의 개발용 React가 이 앱과 다르면
번들에 react-query가 둘 들어가 core의 `useQuery`가 이 앱의 `QueryClientProvider`를 보지 못한다
("No QueryClient set"). React가 둘이면 "Invalid hook call"이다. 막는 것은 셋이다.

- **core의 개발용 React를 이 앱과 같은 `19.3.0`에 정확히 고정한다.** 그러면 core의 사본이 곧 이 앱의
  사본이다. 범위(`~`)로 두면 `pnpm -r update` 한 번에 core만 패치 버전이 올라 다시 갈라진다.
  웹(19.2)은 Vite `resolve.dedupe`가 자기 사본으로 다시 푼다(루트 README).
- **`metro.config.js`의 리졸버**가 core에서 온 이 넷(+`react-native`)의 요청만 앱의 루트에서 다시
  푼다 — 버전이 다시 어긋나도 버티도록. Expo의 워크스페이스 해석(`autolinkingModuleResolution`,
  모노레포에서 기본으로 켜짐)도 react를 묶지만, 그것이 바뀌어도 둘이 되지 않게 함께 둔다.
- **`pnpm build`가 결과를 센다**(`scripts/check-singletons.mjs`). export의 소스맵에서 넷이 각각 한
  디렉토리인지 본다. 위 둘이라는 수단이 아니라 결과를 보므로 수단이 바뀌어도 의미가 있다. core의
  React를 19.2로 되돌리고 리졸버를 끈 사본에서 react-query 두 벌로 실패하는 것을 봤다.

**타입은 따로 고정하지 않았다.** core와 이 앱의 React가 같아 react-query 선언도 한 벌이다. 다시
어긋나 두 벌이 되어도 명목적으로 비교되는 클래스(`QueryClient`)는 둘이 함께 쓰는
`@tanstack/query-core` 한 벌에 있고, `react`는 `paths`로 이 패키지의 `@types/react`에 묶여 있다.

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

### iOS — 처음 TestFlight에 올리기

Apple Developer Program(유료) 계정이 있어야 한다. 무료 Apple ID로는 TestFlight·스토어에 못 올린다.

```bash
# mapsy-native/에서, 사람이 직접 — Apple 로그인·2단계 인증을 묻는 대화형이다
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

- 처음 한 번은 Apple ID로 로그인해 배포 인증서·프로비저닝 프로파일을 EAS가 만들어 보관한다 —
  다음부터 다시 만들지는 않는다(Apple 로그인 여부는 매번 묻는데, 건너뛰어도 된다). App Store
  Connect에 앱 레코드가 없으면 `--auto-submit`이 만든다. 앱 이름은 전 세계에 하나라 "mapsy"가
  이미 쓰이면 묻지 않고 `mapsy (임의 접미사)`로 만든다 — 스토어에 보일 이름이니 App Store Connect의
  앱 정보에서 바꾸거나, 원하는 이름을 `eas.json`의 `submit.production.ios.appName`에 미리 넣어 둔다.
- 첫 업로드가 끝나면 App Store Connect의 앱 ID(앱 정보의 Apple ID, 숫자)를 `eas.json`의
  `submit.production.ios.ascAppId`에 넣는다. 없으면 제출 때마다 앱을 다시 찾느라 Apple 로그인을
  요구하고, 비대화형 제출은 실패한다. 경로에 `ios`가 들고 값은 문자열이다 — eas.json은 모르는 키를
  거부해서, 잘못 넣으면 build·update까지 모든 eas 명령이 멈춘다:
  `"submit": { "production": { "ios": { "ascAppId": "1234567890" } } }`
- 빌드 번호는 EAS가 올린다(`eas.json`의 `appVersionSource: remote` + `autoIncrement`).
- 업로드가 끝나면 App Store Connect에서 처리에 10~30분쯤 걸린다. EAS가 앱을 만들 때 내부 테스트
  그룹 "Team (Expo)"도 만들고 관리자(계정 소유자 포함)를 넣어 두므로, 처리가 끝나면 폰의 TestFlight
  앱에 뜬다. 내부 테스트는 심사가 없다.
- 수출 규정 질문은 묻지 않는다 — `ios.config.usesNonExemptEncryption: false`. 앱의 암호화는 HTTPS와
  세션 저장소의 AES-GCM(expo-crypto → CryptoKit, OS의 것)뿐이다.
- TestFlight 빌드는 올린 날부터 90일 뒤 만료된다. JS만 바뀐 것은 그사이 `eas update`로 내려간다.

**스토어 심사 전에 남은 것** — TestFlight 내부 테스트에는 필요 없다.

- **Apple 토큰 철회.** Apple로 로그인한 사람이 계정을 지우면 Apple REST API로 토큰을 철회해야 한다
  (5.1.1(v)). 계정 삭제(설정 → 계정 삭제)와 Apple 로그인은 있다 — 철회만 Apple 키가 있어야 해 MAPSY-36.
- **Apple 로그인 켜기.** Supabase의 Apple 공급자에 번들 ID — `supabase/README.md` 4-1.
- **개인정보 처리방침 URL**, 스토어 스크린샷·설명, App Privacy 설문.
- **아이콘·스플래시** — 아래 "아직 없는 것".

## 아직 없는 것

- **구매일 날짜 선택기** — 날짜 선택 네이티브 모듈이 없어 `2026-11-29` 꼴의 글자로 받는다(core의
  `parseDay`로 검사).
- **네이티브 Google 계정 선택기** — 위 로그인 절. 지금은 시스템 브라우저다.
- **실기기·Android에서 돌려본 적이 없다.** iOS 시뮬레이터(Xcode 27.2, iPhone 18 Pro)의 개발
  빌드에서는 로그인 왕복, 옷장 그리드, 상세, 사진 캐시, 다크 모드, 로그아웃을 확인했다.

- **아이콘·스플래시.** Expo 템플릿 기본값 그대로다.
- **`react-dom`이 웹의 19.2.8로 깔려 있다.** expo·expo-router의 선택 peer라 pnpm이 워크스페이스에
  있는 웹의 것을 집었고, 네이티브의 `react`는 19.3.0이다. 두 번들 어디에도 안 들어가서 지금은
  무해하지만, `'use dom'` 컴포넌트를 쓰게 되면 `react-dom`을 `react`와 같은 버전으로 직접
  의존해야 한다 — React는 둘의 버전이 다르면 로드 때 거부한다.
