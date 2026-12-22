import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json 위에 카카오 SDK 설정 플러그인을 얹는다 (tickets-v3 F3-75, design-v3 62장).
 * 네이티브 앱 키는 저장소에 두지 않는다(F3-75 8번). 빌드할 때 환경 변수 EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY로 받는다.
 * - 키가 있으면: 플러그인이 Info.plist에 URL 스킴 `kakao{키}`와 LSApplicationQueriesSchemes를 넣고, 앱 JS도 같은 값을 읽는다
 * - 키가 없으면: 플러그인을 넣지 않고(플러그인은 키 없이 실패한다), 앱은 공유 항목을 숨긴다 (kakao-share/kakao-app-key.ts)
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const appKey = process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY ?? "";
  const base = config as ExpoConfig;
  if (appKey === "") return base;
  return {
    ...base,
    plugins: [
      ...(base.plugins ?? []),
      ["@react-native-kakao/core", { nativeAppKey: appKey, ios: {} }],
    ],
  };
};
