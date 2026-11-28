/**
 * 앱의 진입점. `package.json`의 `main`이 이것이다.
 *
 * Expo Router의 기본 진입점(`expo-router/entry`) 앞에 Unistyles 설정을 끼우려고 있다 —
 * 어떤 화면의 `StyleSheet.create`보다 `StyleSheet.configure`가 먼저 돌아야 한다. 순서가
 * 곧 이 파일의 전부다.
 */
import './src/theme/unistyles'
import 'expo-router/entry'
