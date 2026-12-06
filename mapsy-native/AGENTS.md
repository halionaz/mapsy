This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

This package lives in a pnpm workspace. Run these from `mapsy-native/`.

```bash
pnpm expo install <package>  # ALWAYS use instead of pnpm add — resolves SDK-compatible versions
pnpm start                   # start the dev server
pnpm lint                    # oxlint (the repo's linter, not expo lint) + expo install --check (SDK version pins)
pnpm typecheck               # generates route types (expo customize), then tsc --noEmit — bare tsc misses bad hrefs
pnpm build                   # expo export (ios + android, source maps) + one-copy check for react/react-query/supabase-js
pnpm test                    # vitest — pure TS logic only (no component tests yet)
npx expo-doctor              # diagnose dependency and config issues
pnpm expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `npx eas-cli@latest <command>`; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- The bundle ID is `com.halion.mapsy` on both iOS and Android. It is permanent once the app is in the stores — never change it. The same goes for the iOS share extension's bundle ID `com.halion.mapsy.expo-sharing-extension` and App Group `group.com.halion.mapsy` (expo-sharing in `app.json`).
- Packages outside the Expo SDK version table (react-native-unistyles, react-native-nitro-modules, react-native-url-polyfill) are pinned exactly with `pnpm add -E` — `expo install` does not pick or check their versions. See README "SDK 고정표 밖의 의존성".
- Styling is react-native-unistyles v3 via `withUnistylesConfig` in metro.config.js; theme values come from `@mapsy/core/tokens`. `index.ts` must import `src/theme/unistyles` before `expo-router/entry`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
