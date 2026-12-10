import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { exampleShoppingList } from "../shopping/testing/shopping-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import { BEFORE_START_FAILURE, CART_RUN_TEXT } from "./cart-run-text";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";

// F3-54 4·6번 ㉮: 웹뷰가 15/15에서 실패해도 앱은 꺼지지 않고 그 회만 멈추며, 장보기의 쿠팡 링크로 돌아간다.
// 자동 담기 상태를 모르면 꺼짐처럼 그린다.
jest.mock("expo-file-system", () => {
  const files = new Map<string, string>();
  class File {
    private readonly path: string;
    constructor(directory: string, name: string) {
      this.path = `${directory}/${name}`;
    }
    get exists() {
      return files.has(this.path);
    }
    create() {
      files.set(this.path, "");
    }
    textSync() {
      return files.get(this.path) ?? "";
    }
    writeSync(text: string) {
      files.set(this.path, text);
    }
    delete() {
      files.delete(this.path);
    }
  }
  return { File, Paths: { document: "doc" }, __files: files };
});
const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock("../../../extension/src/cart-timing.ts", () => ({
  ...jest.requireActual<typeof import("../../../extension/src/cart-timing.ts")>(
    "../../../extension/src/cart-timing.ts",
  ),
  CART_BETWEEN_ITEMS_MS: { min: 0, max: 0 },
}));

type Props = Record<string, unknown>;

/** 네이티브 웹뷰 대신: `throwOnRender`면 그리다 던진다 (네이티브 부품·모듈이 없는 빌드 흉내) */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const state = {
    props: null as Props | null,
    posted: [] as string[],
    throwOnRender: false,
  };
  function WebView({ ref, ...props }: Props & { ref?: unknown }) {
    if (state.throwOnRender) {
      throw new Error("RNCWebView를 찾지 못함 (흉내)");
    }
    state.props = props;
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: () => {},
      postMessage: (message: string) => state.posted.push(message),
      goBack: () => {},
      reload: () => {},
    }));
    return <View testID="coupang-web-view" />;
  }
  return { __state: state, WebView };
});
const webView = jest.requireMock("react-native-webview").__state as {
  props: Props;
  posted: string[];
  throwOnRender: boolean;
};

const APP_DIR = "./src/app";
const TODAY = "2026-12-02";
const WEEK = "2026-11-30";
let server: FakeServer;

const PORK = "https://www.coupang.com/vp/products/7001";
const TOFU = "https://www.coupang.com/vp/products/7002";
const PORK_NAME = "곰곰 국내산 돼지 목살 구이용 500g";

function savedList(): NonNullable<ShoppingListView["list"]> {
  const list = exampleShoppingList();
  return {
    categories: list.categories.map((category) => ({
      ...category,
      items: category.items.map((item) =>
        item.ingredientId === 1
          ? {
              ...item,
              coupangProduct: {
                url: PORK,
                unitAmount: 500,
                productName: PORK_NAME,
                fillQuantity: 2,
              },
            }
          : item.ingredientId === 2
            ? {
                ...item,
                coupangProduct: { url: TOFU, unitAmount: 1, fillQuantity: 2 },
              }
            : item,
      ),
    })),
  };
}

async function openShopping(autoCart: FakeServer["autoCart"]) {
  server = createFakeServer(TODAY);
  server.shopping[WEEK] = savedList();
  server.autoCart = autoCart;
  installFakeServer(server);
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
}

const ON = { state: "on", consentVersion: "2026-12-09" } as const;

/** 장보기 품목의 쿠팡 링크(F2-44)가 그대로 있다 */
function expectCoupangLinks() {
  expect(
    screen.getByRole("button", { name: "목살 쿠팡에서 저장한 상품 열기" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "두부 쿠팡에서 저장한 상품 열기" }),
  ).toBeTruthy();
}

async function startCartRun() {
  await fireEvent.press(screen.getByRole("button", { name: "모두 담기 (2)" }));
  await screen.findByText("장바구니에 2개 품목을 담을까요?");
  await fireEvent.press(
    screen.getByRole("button", { name: CART_RUN_TEXT.start }),
  );
}

beforeEach(() => {
  storedFiles.clear();
  webView.posted.length = 0;
  webView.throwOnRender = false;
  webDataStoreFake.reset();
  webDataStoreFake.signInToCoupang();
  jest.clearAllMocks();
  // 오류 경계가 잡은 던짐을 React가 console.error로 남긴다 (테스트 출력만 조용히)
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("F3-54 4번: 담기 웹뷰가 실패하면 그 회만 멈추고 쿠팡 링크로 돌아간다", () => {
  const failures: [string, () => Promise<void>][] = [
    [
      "그리다 던짐(네이티브 부품·모듈 없음)",
      async () => {
        webView.throwOnRender = true;
        await startCartRun();
      },
    ],
    [
      "주소를 열지 못함",
      async () => {
        await startCartRun();
        await waitFor(() =>
          expect(webView.props.source).toEqual({ uri: PORK }),
        );
        await act(async () => {
          (webView.props.onError as (event: unknown) => void)({
            nativeEvent: { description: "열지 못함", code: -1004 },
          });
        });
      },
    ],
    [
      "웹뷰 내용 프로세스가 끝남",
      async () => {
        await startCartRun();
        await waitFor(() =>
          expect(webView.props.source).toEqual({ uri: PORK }),
        );
        await act(async () => {
          (webView.props.onContentProcessDidTerminate as () => void)();
        });
      },
    ],
  ];

  it.each(failures)("%s", async (_name, fail) => {
    await openShopping(ON);
    await fail();
    // 앱은 꺼지지 않고, 첫 품목 전이라 담기 전 실패 화면(54.9 "쿠팡 화면을 열지 못했습니다")
    const failure = BEFORE_START_FAILURE.webview_failed;
    await screen.findByText(failure.title);
    expect(screen.getByText(failure.body)).toBeTruthy();
    // 그날 담은 기록에 아무것도 남지 않는다
    expect(storedFiles.get("doc/coupang-carted-today.json")).toBeUndefined();
    webView.throwOnRender = false;
    const closes = screen.getAllByRole("button", { name: CART_RUN_TEXT.close });
    await fireEvent.press(closes.at(-1) as (typeof closes)[number]);
    await waitFor(() => expect(screen.queryByText(failure.title)).toBeNull());
    // 장보기: 쿠팡 링크 그대로, 같은 날 다시 누를 수 있다(저절로 다시 하지 않음)
    expectCoupangLinks();
    await startCartRun();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
  });

  // 둘째 품목부터의 실패(결과 목록의 "앱 안에서 쿠팡 화면을 열지 못했습니다" 알림 줄)와 주입 코드가 정해진 시간 안에
  // 답하지 않음은 use-cart-run.test.tsx "F3-48 7번" 묶음이 같은 끝(webview_failed)을 본다
});

describe("F3-54 4번: 저장 웹뷰가 실패하면 저장만 멈추고 쿠팡 링크로 돌아간다", () => {
  async function openPorkSave() {
    await openShopping(ON);
    await fireEvent.press(
      screen.getByRole("button", {
        name: `목살 ${COUPANG_SAVE_TEXT.entryChange}`,
      }),
    );
    await screen.findByText(COUPANG_SAVE_TEXT.title("목살"));
  }

  async function closeFailure() {
    expect(
      screen.getByText(COUPANG_SAVE_TEXT.webviewFailed.title),
    ).toBeTruthy();
    await fireEvent.press(
      within(screen.getByTestId("coupang-save-failure")).getByRole("button", {
        name: COUPANG_SAVE_TEXT.webviewFailed.action,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText(COUPANG_SAVE_TEXT.title("목살"))).toBeNull(),
    );
    expectCoupangLinks();
    expect(
      screen.getByRole("button", {
        name: `목살 ${COUPANG_SAVE_TEXT.entryChange}`,
      }),
    ).toBeTruthy();
  }

  it("그리다 던짐: 오류 화면, 닫으면 장보기", async () => {
    webView.throwOnRender = true;
    await openPorkSave();
    await screen.findByTestId("coupang-save-failure");
    webView.throwOnRender = false;
    await closeFailure();
  });

  it("정해진 시간(20초) 안에 웹뷰가 아무 알림도 주지 않음: 오류 화면", async () => {
    // 저장 화면이 열리기 전부터 가짜 시계 (시간 제한은 웹뷰를 여는 순간 건다)
    jest.useFakeTimers();
    try {
      await openPorkSave();
      await act(async () => {
        jest.advanceTimersByTime(19_999);
      });
      expect(screen.queryByTestId("coupang-save-failure")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(screen.getByTestId("coupang-save-failure")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
    await closeFailure();
  });

  it("이동 알림이 한 번이라도 오면 그 시간 제한은 없다", async () => {
    await openPorkSave();
    await act(async () => {
      (webView.props.onNavigationStateChange as (state: unknown) => void)({
        url: PORK,
        loading: true,
        canGoBack: false,
      });
    });
    jest.useFakeTimers();
    try {
      await act(async () => {
        jest.advanceTimersByTime(25_000);
      });
    } finally {
      jest.useRealTimers();
    }
    expect(screen.queryByTestId("coupang-save-failure")).toBeNull();
  });
});

describe("F3-54 6번: 자동 담기 상태를 모르면 꺼짐처럼 — 웹뷰 입구가 없다", () => {
  function expectNoWebViewEntry() {
    expect(screen.queryByRole("button", { name: /^모두 담기/ })).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: new RegExp(
          `${COUPANG_SAVE_TEXT.entrySave}$|${COUPANG_SAVE_TEXT.entryChange}$`,
        ),
      }),
    ).toBeNull();
  }

  it("장보기 응답에 autoCart가 없음", async () => {
    await openShopping(null);
    expectNoWebViewEntry();
    expectCoupangLinks();
  });

  it("모르는 값", async () => {
    await openShopping({
      state: "paused" as never,
      consentVersion: "2026-12-09",
    });
    expectNoWebViewEntry();
    expectCoupangLinks();
  });

  it("장보기 읽기 실패", async () => {
    server = createFakeServer(TODAY);
    server.shopping[WEEK] = savedList();
    server.autoCart = ON;
    server.failShopping = true;
    installFakeServer(server);
    await renderRouter(APP_DIR, { initialUrl: "/shopping" });
    await waitFor(() =>
      expect(server.calls.some((call) => call.includes("/shopping-list"))).toBe(
        true,
      ),
    );
    await act(async () => {});
    expectNoWebViewEntry();
  });
});
