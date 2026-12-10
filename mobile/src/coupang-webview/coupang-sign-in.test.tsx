import { act, render, screen } from "@testing-library/react-native";
import {
  COUPANG_SIGNED_IN_COOKIES,
  COUPANG_SIGNED_OUT_COOKIES,
  webDataStoreFake,
} from "../testing/web-data-store-fake";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";
import { CoupangSignInStep } from "./coupang-sign-in-step";
import { CART_INJECT_SOURCE } from "./generated/cart-inject";
import { SAVE_INJECT_SOURCE } from "./generated/save-inject";
import { hasCoupangSignIn } from "./has-coupang-sign-in";
import {
  COUPANG_SIGN_IN_URL,
  isSignInFinishedMove,
} from "./sign-in-navigation";

// 앱 tsconfig에는 Node 타입이 없어 이 테스트가 쓰는 만큼만 적는다 (haptic-audit.test.ts와 같음)
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require("node:fs") as {
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: "utf8") => string;
  statSync: (path: string) => { isDirectory: () => boolean };
};
const { join } = require("node:path") as {
  join: (...parts: string[]) => string;
};

type Props = Record<string, unknown>;

// 화면 틀(SafeAreaProvider) 없이 판만 그린다 — 안전 영역은 0 (레일 여백은 webview-rail.test.tsx)
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

/** 네이티브 웹뷰 대신 받은 prop을 남기는 대역 (앱 밖 확인 ㉮, 공통 사실 10) */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const state = { props: null as Props | null };
  function WebView(props: Props) {
    state.props = props;
    return <View testID="coupang-web-view" />;
  }
  return { __state: state, WebView };
});

const mock = jest.requireMock("react-native-webview").__state as {
  props: Props;
};

const HOME = "https://www.coupang.com/";

/** 웹뷰가 메인 프레임 주소 변화를 알린다 (onNavigationStateChange) */
async function navigate(url: string) {
  await act(async () => {
    (mock.props.onNavigationStateChange as (state: { url: string }) => void)({
      url,
    });
  });
}

async function renderStep(purpose: "cart" | "save" = "cart") {
  const onSignedIn = jest.fn();
  const onFailure = jest.fn();
  const view = await render(
    <CoupangSignInStep
      purpose={purpose}
      onSignedIn={onSignedIn}
      onFailure={onFailure}
    />,
  );
  return { onSignedIn, onFailure, view };
}

beforeEach(() => webDataStoreFake.reset());
afterEach(() => jest.restoreAllMocks());

describe("F3-47 1번 — 로그인 여부는 CT_AT 쿠키 이름으로만 (400행 Q-F47-1 A)", () => {
  it("쿠키 0개면 로그인 안 됨", async () => {
    expect(await hasCoupangSignIn()).toBe(false);
  });

  it("CT_AT 아닌 쿠팡 쿠키만 있으면(로그인 전 실제 이름, CT_LSID 포함) 로그인 안 됨", async () => {
    webDataStoreFake.cookies = [...COUPANG_SIGNED_OUT_COOKIES];
    expect(await hasCoupangSignIn()).toBe(false);
  });

  it("로그인 뒤 실제 쿠키 이름이 있으면 로그인 됨 (참/거짓 하나만 돌려받는다)", async () => {
    webDataStoreFake.signInToCoupang();
    const result = await hasCoupangSignIn();
    expect(result).toBe(true);
    expect(typeof result).toBe("boolean");
  });

  it("CT_AT만 있어도 로그인 됨, 쿠팡 밖 도메인의 CT_AT은 아님", async () => {
    webDataStoreFake.cookies = [{ name: "CT_AT", domain: "evil.example" }];
    expect(await hasCoupangSignIn()).toBe(false);
    webDataStoreFake.cookies = [{ name: "CT_AT", domain: ".coupang.com" }];
    expect(await hasCoupangSignIn()).toBe(true);
  });

  it("확인이 실패하면 로그인 안 됨으로 본다", async () => {
    webDataStoreFake.signInToCoupang();
    webDataStoreFake.failCheck = true;
    expect(await hasCoupangSignIn()).toBe(false);
  });

  it("대역의 로그인 뒤 쿠키 이름은 시험 앱 1 기록(160·162줄)의 것", () => {
    expect(COUPANG_SIGNED_IN_COOKIES.map((cookie) => cookie.name)).toContain(
      "CT_AT",
    );
  });

  it("모듈이 없는 옛 빌드면 로그인 안 됨으로 본다", async () => {
    webDataStoreFake.signInToCoupang();
    webDataStoreFake.uninstall();
    expect(await hasCoupangSignIn()).toBe(false);
  });
});

describe("F3-47 1번 — 로그인 끝 주소 변화 (실제 쿠팡 기록 login.pang → www.coupang.com)", () => {
  it.each([
    [COUPANG_SIGN_IN_URL, HOME, true],
    [COUPANG_SIGN_IN_URL, "https://www.coupang.com/np/search?q=a", true],
    [null, HOME, false],
    [HOME, HOME, false],
    [COUPANG_SIGN_IN_URL, COUPANG_SIGN_IN_URL, false],
    [COUPANG_SIGN_IN_URL, "https://evil.example/", false],
    [COUPANG_SIGN_IN_URL, "https://www.coupang.com.evil.example/", false],
  ])("%s → %s: %s", (from, to, expected) => {
    expect(isSignInFinishedMove(from, to)).toBe(expected);
  });
});

describe("F3-47 1·2번 — 쿠팡 로그인 판 (54.6)", () => {
  it("안내 띠 네 줄과 쿠팡 로그인 화면을 연 누를 수 있는 웹뷰(담기 주입 파일)", async () => {
    await renderStep("cart");
    expect(screen.getByText(COUPANG_SIGN_IN_TEXT.lead.cart)).toBeTruthy();
    for (const note of COUPANG_SIGN_IN_TEXT.notes) {
      expect(screen.getByText(note)).toBeTruthy();
    }
    expect(mock.props.source).toEqual({ uri: COUPANG_SIGN_IN_URL });
    expect(mock.props.injectedJavaScript).toBe(CART_INJECT_SOURCE);
    expect(mock.props.pointerEvents).toBeUndefined();
  });

  it("저장에서 열면 1번 줄만 바뀌고 저장 주입 파일", async () => {
    await renderStep("save");
    expect(screen.getByText(COUPANG_SIGN_IN_TEXT.lead.save)).toBeTruthy();
    expect(screen.queryByText(COUPANG_SIGN_IN_TEXT.lead.cart)).toBeNull();
    expect(mock.props.injectedJavaScript).toBe(SAVE_INJECT_SOURCE);
  });

  it("두 겹 판정: 로그인 화면 → www.coupang.com + CT_AT이면 로그인 끝 (한 번만)", async () => {
    const { onSignedIn } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    webDataStoreFake.signInToCoupang(); // 쿠팡이 로그인 응답에서 쿠키를 둔다
    await navigate(HOME); // 싣기 시작
    await navigate(HOME); // 싣기 끝
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("주소는 옮겨 갔는데 CT_AT이 없으면 로그인 판에 머문다", async () => {
    const { onSignedIn } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    webDataStoreFake.cookies = [...COUPANG_SIGNED_OUT_COOKIES];
    await navigate(HOME);
    await navigate(HOME);
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(webDataStoreFake.checkCalls).toBeGreaterThan(0);
  });

  it("쿠키가 주소 변화보다 늦게 저장소에 닿아도 www.coupang.com에 있는 동안 다시 확인한다", async () => {
    const { onSignedIn } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    await navigate(HOME);
    expect(onSignedIn).not.toHaveBeenCalled();
    webDataStoreFake.signInToCoupang();
    await navigate(HOME);
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("쿠키가 있어도 로그인 화면에 머무는 동안은 로그인 끝으로 보지 않는다", async () => {
    webDataStoreFake.signInToCoupang();
    const { onSignedIn } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    await navigate(`${COUPANG_SIGN_IN_URL}?error=1`);
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(webDataStoreFake.checkCalls).toBe(0);
  });

  it("로그인 화면을 거치지 않은 www.coupang.com 알림은 로그인 끝이 아니다", async () => {
    webDataStoreFake.signInToCoupang();
    const { onSignedIn } = await renderStep();
    await navigate(HOME);
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("www.coupang.com에서 로그인 화면으로 돌아가면 다시 옮겨 갈 때까지 확인하지 않는다", async () => {
    const { onSignedIn } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    await navigate(HOME);
    await navigate(COUPANG_SIGN_IN_URL);
    webDataStoreFake.signInToCoupang();
    const calls = webDataStoreFake.checkCalls;
    await navigate(COUPANG_SIGN_IN_URL);
    expect(webDataStoreFake.checkCalls).toBe(calls);
    await navigate(HOME);
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("확인을 기다리는 사이 판이 닫히면(xmark) 담기를 시작하지 않는다", async () => {
    let answer: (value: boolean) => void = () => {};
    const check = jest
      .spyOn(webDataStoreFake, "hasCoupangSignInCookieAsync")
      .mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            answer = resolve;
          }),
      );
    const { onSignedIn, view } = await renderStep();
    await navigate(COUPANG_SIGN_IN_URL);
    await navigate(HOME);
    expect(check).toHaveBeenCalled();
    await view.unmount();
    await act(async () => answer(true));
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("웹뷰 실패는 부르는 쪽으로 넘긴다 (54.9)", async () => {
    const { onFailure } = await renderStep();
    await act(async () => {
      (mock.props.onError as (event: unknown) => void)({
        nativeEvent: { description: "offline", code: -1009 },
      });
    });
    expect(onFailure).toHaveBeenCalledWith({
      kind: "load-error",
      url: COUPANG_SIGN_IN_URL,
      description: "offline",
      code: -1009,
    });
  });
});

describe("F3-47 1·3번 코드 검사 — 쿠키 값과 로그인 칸 값을 다루는 곳이 없다", () => {
  const MOBILE = join(__dirname, "..", "..");

  it("네이티브 모듈은 쿠키의 이름·도메인만 보고 값을 읽지 않는다", () => {
    const swift = readFileSync(
      join(MOBILE, "modules/web-data-store/ios/WebDataStoreModule.swift"),
      "utf8",
    );
    expect(swift).toContain('cookie.name == "CT_AT"');
    expect(swift).not.toMatch(/\.value\b/);
    expect(swift).not.toMatch(/properties/);
  });

  it("앱 코드에 쿠키를 읽는 길이 없다 (확인 함수 하나만 참/거짓을 받는다)", () => {
    const offenders = appSources(join(MOBILE, "src")).filter((file) =>
      /document\.cookie|getAllCookies|CookieManager|getCookies|sharedCookiesEnabled/.test(
        readFileSync(file, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("앱 웹뷰 코드에 로그인 칸 값(아이디·비밀번호)을 받는 자리가 없다", () => {
    const offenders = appSources(join(MOBILE, "src/coupang-webview")).filter(
      (file) =>
        /password|loginId|login_id|userId|email/i.test(
          readFileSync(file, "utf8"),
        ),
    );
    expect(offenders).toEqual([]);
  });
});

/** 앱 코드: 테스트와 묶은 주입 파일(웹뷰 안에서 돌고 가드에서 끝남, F3-46 3번)을 뺀 ts·tsx */
function appSources(dir: string): string[] {
  return listSources(dir).filter(
    (file) => !file.includes("/generated/") && !file.includes(".test."),
  );
}

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listSources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
