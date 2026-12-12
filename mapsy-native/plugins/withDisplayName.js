/**
 * 홈 화면과 공유 시트에 보이는 이름을 정한다. expo `name`은 iOS 프로젝트·타깃 이름도 정해서
 * `mapsy`로 두고, 보이는 이름만 여기서 바꾼다.
 *
 * - Android: 기본 `app_name`. 지역화(`locales`)로는 한국어 기기만 바뀐다.
 * - iOS 공유 확장: expo-sharing이 확장 Info.plist의 표시 이름을 `$(PRODUCT_NAME)`, 곧
 *   `expo-sharing-extension`으로 쓰고 바꿀 옵션이 없다. 그 파일은 expo-sharing의 dangerous mod가
 *   쓰므로 모든 dangerous mod 뒤에 도는 finalized mod로 덮는다. expo-sharing의 iOS를 끄면 그
 *   파일이 없어 prebuild가 멈추니, 이 부분도 함께 뺀다.
 * - iOS 앱 자체는 `ios.infoPlist.CFBundleDisplayName`이 맡는다.
 */
const fs = require('node:fs')
const path = require('node:path')
const { AndroidConfig, withFinalizedMod, withStringsXml } = require('expo/config-plugins')

/** expo-sharing이 정하는 확장 타깃 이름(`app.json`의 확장 번들 ID와 같이 고정이다). */
const SHARE_EXTENSION_TARGET = 'expo-sharing-extension'

module.exports = function withDisplayName(config, displayName) {
  config = withStringsXml(config, (config) => {
    config.modResults = AndroidConfig.Strings.setStringItem(
      [AndroidConfig.Resources.buildResourceItem({ name: 'app_name', value: displayName })],
      config.modResults,
    )
    return config
  })

  return withFinalizedMod(config, [
    'ios',
    (config) => {
      const file = path.join(
        config.modRequest.platformProjectRoot,
        SHARE_EXTENSION_TARGET,
        'Info.plist',
      )
      const plist = fs.readFileSync(file, 'utf8')
      const named = plist.replace(
        /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/,
        // 함수로 넘겨 이름 속 `$`가 치환 패턴으로 읽히지 않게 한다. XML 이스케이프는 하지 않는다.
        (_, open, close) => `${open}${displayName}${close}`,
      )
      // 못 찾고 넘어가면 공유 시트에 타깃 이름이 그대로 뜬다 — 빌드를 멈춘다.
      if (named === plist) throw new Error(`${file}에서 CFBundleDisplayName을 찾지 못함`)
      fs.writeFileSync(file, named)
      return config
    },
  ])
}
