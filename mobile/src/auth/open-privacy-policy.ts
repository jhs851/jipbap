/**
 * 처리방침 열기 (design-v3 31.9): 앱 안 브라우저 시트(expo-web-browser, iOS Safari 보기)로 F3-12가 게시한 주소를 연다.
 * 시트를 닫으면 하던 화면 그대로다. 주소는 빌드 설정 `EXPO_PUBLIC_PRIVACY_URL`.
 * 브라우저를 여는 것 자체가 실패하면(주소 없음, 웹 브라우저 네이티브가 없는 빌드, 함수 오류) false → 화면이 실패 알림 줄을 띄운다.
 * 오프라인이면 시트 안에 Safari의 연결 오류가 보인다 (앱이 미리 검사하지 않는다).
 */
import { nativeAvailability } from "../ui/native-availability";

export function privacyPolicyUrl(): string | null {
  const value = process.env.EXPO_PUBLIC_PRIVACY_URL;
  return typeof value === "string" && value.startsWith("https://")
    ? value
    : null;
}

export async function openPrivacyPolicy(): Promise<boolean> {
  const url = privacyPolicyUrl();
  if (url === null || !nativeAvailability.webBrowser) return false;
  try {
    const WebBrowser =
      require("expo-web-browser") as typeof import("expo-web-browser");
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    return false;
  }
}
