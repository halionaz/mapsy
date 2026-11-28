# mapsy-native

mapsy의 iOS·Android 앱. Expo SDK 58(React Native 0.88) + Expo Router.

웹(`mapsy-frontend`)이 이미 있으므로 이 패키지는 웹 타깃을 내지 않는다 — `app.json`의
`platforms`가 iOS·Android뿐이다.

## 시작하기

```bash
# 저장소 루트에서
pnpm install
pnpm dev:native      # Metro. 시뮬레이터는 i / a
```

네이티브 모듈이 든 라이브러리를 더하면 Expo Go로는 안 뜨고 개발 빌드가 필요하다
(`npx expo run:ios`, `eas build --profile development`).

> **번들 ID를 정하기 전(MAPSY-29)에 개발 빌드를 돌리면 `app.json`·`package.json`이 바뀐다.**
> `run:*`과 `prebuild`는 비어 있는 ID를 묻지 않고 `com.anonymous.mapsy`(로그인했다면
> `com.<expo 계정>.mapsy`)로 채워 `app.json`에 쓰고, `ios`·`android` 스크립트도
> `expo run:*`으로 바꿔 쓴다. 그 변경은 커밋하지 않는다 — 스토어에 한 번 올라간 ID는 못 바꾼다.

**의존성은 `pnpm expo install <pkg>`로 더한다.** `pnpm add`는 SDK와 맞는 버전을 고르지 않는다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `pnpm start` | Metro 개발 서버 |
| `pnpm lint` | oxlint + 네이티브 의존성이 SDK 58 고정 버전인지 검사(`expo install --check`) — 아래 참고 |
| `pnpm typecheck` | 라우트 타입을 만든 뒤 `tsc --noEmit` — 아래 참고 |
| `pnpm build` | `expo export`로 iOS·Android 번들 생성 — CI가 번들링이 깨지지 않았는지 보는 자리 |

`test`는 아직 대상이 없어 그렇다고 출력만 한다. 첫 로직이 들어올 때 러너를 붙인다.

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

채널은 `eas.json`의 빌드 프로필마다 하나다 — `development`(개발 클라이언트), `preview`(내부 배포),
`production`(스토어). 빌드는 자기 채널의 업데이트만 받는다.

```bash
# mapsy-native/에서
npx eas-cli@latest build --profile production --platform ios     # 네이티브가 바뀌었을 때만
npx eas-cli@latest update --channel production --message "…"     # 그 외 전부
npx eas-cli@latest fingerprint:compare                           # 이번 변경에 빌드가 필요한지 확인
```

**첫 스토어 빌드는 번들 ID(MAPSY-29)가 있어야 한다.** OTA는 `expo-updates`가 든 빌드에만 내려가므로,
그 빌드가 나가기 전까지는 보낼 곳이 없다.

## 아직 없는 것

- **번들 ID** (MAPSY-29). `ios.bundleIdentifier`·`android.package`가 비어 있다. 스토어에 올린 뒤에는 못
  바꾸므로 정해서 넣는다. 그 전의 개발 빌드가 채우는 자리표시 값은 위 시작하기 참고.
- **아이콘·스플래시.** Expo 템플릿 기본값 그대로다.
- **`react-dom`이 웹의 19.2.8로 깔려 있다.** expo·expo-router의 선택 peer라 pnpm이 워크스페이스에
  있는 웹의 것을 집었고, 네이티브의 `react`는 19.3.0이다. 두 번들 어디에도 안 들어가서 지금은
  무해하지만, `'use dom'` 컴포넌트를 쓰게 되면 `react-dom`을 `react`와 같은 버전으로 직접
  의존해야 한다 — React는 둘의 버전이 다르면 로드 때 거부한다.
- **EAS 프로젝트 연결** — `eas init`이 expo.dev 프로젝트를 만들고 `app.json`에 ID를 쓴다. Expo 계정
  로그인이 필요하다.
