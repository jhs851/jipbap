import { requireOptionalNativeModule } from "expo";

type WebDataStoreModule = { clearAllAsync(): Promise<void> };

/**
 * 앱 안 쿠팡 웹뷰의 웹사이트 데이터(쿠키 포함)를 모두 지운다 (F3-47 4·5번, docs/stack-v2.md E.15.4).
 * 로컬 Expo 모듈 `mobile/modules/web-data-store/`(WKWebsiteDataStore.default 전체 지우기)를 부른다. 기기 안의 일이라
 * 인터넷이 필요 없다. 모듈이 없는 옛 빌드(웹뷰도 없다)에서는 지울 것이 없으므로 아무것도 하지 않는다.
 * 지우다 실패해도 로그아웃은 막지 않는다(로그아웃할 길이 늘 있어야 한다, 34.2).
 * 결과: 지웠으면 "cleared", 모듈이 없으면 "no-module", 실패하면 "failed".
 */
export async function clearWebDataStore(): Promise<
  "cleared" | "no-module" | "failed"
> {
  const native =
    requireOptionalNativeModule<WebDataStoreModule>("WebDataStore");
  if (native === null) return "no-module";
  try {
    await native.clearAllAsync();
    return "cleared";
  } catch {
    return "failed";
  }
}
