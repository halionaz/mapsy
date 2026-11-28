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

**의존성은 `pnpm expo install <pkg>`로 더한다.** `pnpm add`는 SDK와 맞는 버전을 고르지 않는다.

## 스크립트

| 명령 | 설명 |
|---|---|
| `pnpm start` | Metro 개발 서버 |
| `pnpm lint` | oxlint — 버전은 `pnpm-workspace.yaml`의 catalog 한 곳에 있다 |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm build` | `expo export`로 iOS·Android 번들 생성 — CI가 번들링이 깨지지 않았는지 보는 자리 |

`test`는 아직 대상이 없어 그렇다고 출력만 한다. 첫 로직이 들어올 때 러너를 붙인다.

## 네이티브 디렉토리

`ios/`·`android/`는 커밋하지 않는다. `npx expo prebuild`가 `app.json`과 config plugin에서
만드는 생성물이다(CNG). 네이티브 설정은 거기서 바꾼다.

## 아직 없는 것

- **번들 ID** (MAPSY-29). `ios.bundleIdentifier`·`android.package`가 비어 있다. 스토어에 올린 뒤에는 못
  바꾸므로 정해서 넣는다.
- **아이콘·스플래시.** Expo 템플릿 기본값 그대로다.
- **EAS 설정**(`eas.json`), 로그인, 옷장 화면 — 웹의 로직을 `packages/core`로 옮기는 것과 같이 간다.
