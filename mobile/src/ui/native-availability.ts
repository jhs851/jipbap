import { requireOptionalNativeModule } from "expo";
import { TurboModuleRegistry } from "react-native";

/**
 * 지금 설치된 빌드에 네이티브 부분이 들어 있는지 (새 EAS 빌드 전후를 함께 견디기 위해).
 * 없는 빌드에서 그 부품을 그리면 "Unimplemented component" 상자가 나오므로, 쓰는 쪽이 대신 그릴 것을 고른다.
 * - expo-symbols: SF Symbols 아이콘 (design-v2 1.8)
 * - @expo/ui: 시스템 메뉴 (1.12, 끼니 "…")
 * - expo-notifications: 로컬 알림과 권한 (11장, F2-17)
 * - expo-widgets: "오늘 식단" 위젯 (10장, F2-15)
 * - expo-secure-store: AI 잠금 풀기 값을 두는 Keychain (14장, F2-23). 2026-11-30 의존성에 더했고 다음 네이티브 빌드부터 있다
 * - v3 계정(F3-01~03, 2026-12-01 의존성에 더함, 다음 네이티브 빌드부터): Apple 로그인(expo-apple-authentication),
 *   Google 로그인(@react-native-google-signin, 터보 모듈 RNGoogleSignin), 앱 안 브라우저(expo-web-browser, 처리방침 31.9),
 *   붙여 넣기 판(expo-clipboard, 31.4 주소 복사)
 */
export const nativeAvailability = {
  symbols: requireOptionalNativeModule("SymbolModule") !== null,
  expoUi: requireOptionalNativeModule("ExpoUI") !== null,
  notifications:
    requireOptionalNativeModule("ExpoNotificationPermissionsModule") !== null,
  widgets: requireOptionalNativeModule("ExpoWidgets") !== null,
  secureStore: requireOptionalNativeModule("ExpoSecureStore") !== null,
  appleSignIn: requireOptionalNativeModule("ExpoAppleAuthentication") !== null,
  googleSignIn: TurboModuleRegistry.get("RNGoogleSignin") !== null,
  webBrowser: requireOptionalNativeModule("ExpoWebBrowser") !== null,
  clipboard: requireOptionalNativeModule("ExpoClipboard") !== null,
} as const;
