import { requireOptionalNativeModule } from "expo";

type CoupangSignInCookieModule = {
  /** `.coupang.com`에 `CT_AT` 쿠키가 있는지만 돌려준다 (값은 읽지 않는다) */
  hasCoupangSignInCookieAsync(): Promise<boolean>;
};

/**
 * 앱 안 쿠팡 웹뷰에 쿠팡 로그인이 있는지 (F3-47 1·2번, decisions 400행 Q-F47-1 A, docs/stack-v2.md E.15.10).
 * 로컬 모듈 `WebDataStore`가 웹뷰 기본 저장소에서 `.coupang.com`의 `CT_AT` 쿠키를 **이름으로만** 찾는다.
 * 쿠키 값은 모듈도 이 함수도 다루지 않는다(돌려받는 것은 참/거짓 하나).
 * 모듈이 없거나(옛 빌드) 확인이 실패하면 "로그인 안 됨"으로 본다 — 로그인 판을 여는 쪽이 안전하다.
 */
export async function hasCoupangSignIn(): Promise<boolean> {
  const native =
    requireOptionalNativeModule<CoupangSignInCookieModule>("WebDataStore");
  if (native === null) return false;
  try {
    return (await native.hasCoupangSignInCookieAsync()) === true;
  } catch {
    return false;
  }
}
