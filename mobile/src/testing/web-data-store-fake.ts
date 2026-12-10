/**
 * 로컬 Expo 모듈 `WebDataStore`(앱 안 쿠팡 웹뷰 저장소 지우기, F3-47 4번)의 동작하는 대역.
 * jest-expo에는 이 모듈이 없으므로 `globalThis.expo.modules`에 넣어 `requireOptionalNativeModule`이 찾게 한다.
 * 쿠키 수는 가짜 값이다(쿠팡에 로그인했다고 치면 테스트가 늘려 둔다).
 */
export const webDataStoreFake = {
  installed: true,
  clearCalls: 0,
  cookies: 0,
  fail: false,
  async clearAllAsync(): Promise<void> {
    webDataStoreFake.clearCalls += 1;
    if (webDataStoreFake.fail) throw new Error("지우기 실패");
    webDataStoreFake.cookies = 0;
  },
  reset(): void {
    webDataStoreFake.installed = true;
    webDataStoreFake.clearCalls = 0;
    webDataStoreFake.cookies = 0;
    webDataStoreFake.fail = false;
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
  };
}

install();
