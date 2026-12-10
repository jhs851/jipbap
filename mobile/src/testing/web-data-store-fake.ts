/** 대역 저장소의 쿠키 한 개. 이름과 도메인만 둔다(앱은 값을 다루지 않는다, F3-47 1번). */
export type FakeCookie = { name: string; domain: string };

/**
 * 실제 쿠팡 로그인 뒤 웹뷰 저장소에 생기는 쿠키 이름 (시험 앱 1 out.jsonl 160·162줄, docs/stack-v2.md E.15.10).
 * 로그인 전(31·33·284줄)에는 이 이름들이 없다.
 */
export const COUPANG_SIGNED_IN_COOKIES: readonly FakeCookie[] = [
  "CT_AT",
  "ILOGIN",
  "member_srl",
  "rememberme",
  "CUPT",
  "CSID",
  "CPUSR_RL",
].map((name) => ({ name, domain: ".coupang.com" }));

/**
 * 로그인 전에도 있는 쿠팡 쿠키 (시험 앱 1 out.jsonl 31·33줄의 이름 일부). 로그인 판정에 쓰이면 안 된다 —
 * `CT_LSID`는 `CT_`로 시작하지만 로그인 전(로그인 화면)에 생긴다.
 */
export const COUPANG_SIGNED_OUT_COOKIES: readonly FakeCookie[] = [
  "CT_LSID",
  "PCID",
  "sid",
  "x-coupang-accept-language",
].map((name) => ({ name, domain: ".coupang.com" }));

/**
 * 로컬 Expo 모듈 `WebDataStore`(앱 안 쿠팡 웹뷰 저장소 지우기·로그인 쿠키 이름 확인, F3-47)의 동작하는 대역.
 * jest-expo에는 이 모듈이 없으므로 `globalThis.expo.modules`에 넣어 `requireOptionalNativeModule`이 찾게 한다.
 * 쿠키는 가짜다(쿠팡에 로그인했다고 치면 테스트가 넣어 둔다). 로그인 판정은 네이티브 본문
 * (modules/web-data-store/ios/WebDataStoreModule.swift)과 같은 조건이다: 이름 `CT_AT` + 도메인 coupang.com.
 */
export const webDataStoreFake = {
  installed: true,
  clearCalls: 0,
  checkCalls: 0,
  cookies: [] as FakeCookie[],
  fail: false,
  failCheck: false,
  async clearAllAsync(): Promise<void> {
    webDataStoreFake.clearCalls += 1;
    if (webDataStoreFake.fail) throw new Error("지우기 실패");
    webDataStoreFake.cookies = [];
  },
  async hasCoupangSignInCookieAsync(): Promise<boolean> {
    webDataStoreFake.checkCalls += 1;
    if (webDataStoreFake.failCheck) throw new Error("확인 실패");
    return webDataStoreFake.cookies.some(
      (cookie) =>
        cookie.name === "CT_AT" &&
        (cookie.domain === "coupang.com" ||
          cookie.domain.endsWith(".coupang.com")),
    );
  },
  /** 쿠팡에 로그인한 웹뷰 저장소로 만든다 */
  signInToCoupang(): void {
    webDataStoreFake.cookies = [
      ...COUPANG_SIGNED_OUT_COOKIES,
      ...COUPANG_SIGNED_IN_COOKIES,
    ];
  },
  reset(): void {
    webDataStoreFake.installed = true;
    webDataStoreFake.clearCalls = 0;
    webDataStoreFake.checkCalls = 0;
    webDataStoreFake.cookies = [];
    webDataStoreFake.fail = false;
    webDataStoreFake.failCheck = false;
    install();
  },
  uninstall(): void {
    webDataStoreFake.installed = false;
    const modules = expoModules();
    delete modules.WebDataStore;
  },
};

function expoModules(): Record<string, unknown> {
  const holder = globalThis as unknown as {
    expo?: { modules?: Record<string, unknown> };
  };
  holder.expo ??= {};
  holder.expo.modules ??= {};
  return holder.expo.modules;
}

function install(): void {
  expoModules().WebDataStore = {
    clearAllAsync: () => webDataStoreFake.clearAllAsync(),
    hasCoupangSignInCookieAsync: () =>
      webDataStoreFake.hasCoupangSignInCookieAsync(),
  };
}

install();
