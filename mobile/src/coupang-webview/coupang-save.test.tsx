import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert, Dimensions, Keyboard, StyleSheet } from "react-native";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { exampleShoppingList } from "../shopping/testing/shopping-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";

// F3-51 (design-v3 55장) ㉮: 장보기의 저장 입구에서 저장 화면까지. 웹뷰는 대역이고, 웹뷰가 보내는 이동·메시지를 흉내 낸다.
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));
// 아래 안전 영역 시험(55.5 입력 판)만 bottom을 바꾼다 — 나머지는 0
const insets = { top: 0, right: 0, bottom: 0, left: 0 };
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => insets,
}));
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

type Props = Record<string, unknown>;

/** 네이티브 웹뷰 대신: 받은 prop과 앱이 보낸 명령·뒤로·새로 고침을 남긴다 */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const state = {
    props: null as Props | null,
    posted: [] as string[],
    goBack: 0,
    reload: 0,
    mounts: 0,
  };
  function WebView({ ref, ...props }: Props & { ref?: unknown }) {
    state.props = props;
    React.useEffect(() => {
      state.mounts += 1;
    }, []);
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: () => {},
      postMessage: (message: string) => state.posted.push(message),
      goBack: () => {
        state.goBack += 1;
      },
      reload: () => {
        state.reload += 1;
      },
    }));
    return <View testID="coupang-web-view" />;
  }
  return { __state: state, WebView };
});
const webView = jest.requireMock("react-native-webview").__state as {
  props: Props;
  posted: string[];
  goBack: number;
  reload: number;
  mounts: number;
};

const APP_DIR = "./src/app";
const TODAY = "2026-12-02";
const WEEK = "2026-11-30";
let server: FakeServer;

const SEARCH = "https://www.coupang.com/np/search?q=a";
const PORK = "https://www.coupang.com/vp/products/7001?itemId=1&vendorItemId=2";
const OTHER = "https://www.coupang.com/vp/products/7009";
const PORK_NAME = "곰곰 국내산 돼지 목살 구이용 500g";
const OTHER_NAME = "한돈 국내산 돼지 목살 구이용 (냉장), 1kg, 1개";

/** 목살에 상품을 저장해 둔 목록 (바꾸기·지우기) */
function savedPorkList(): NonNullable<ShoppingListView["list"]> {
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
          : item,
      ),
    })),
  };
}

/** 현미밥을 분량 없는 살 것으로 바꾼 목록 (F3-51 5번) */
function noAmountList(): NonNullable<ShoppingListView["list"]> {
  const list = exampleShoppingList();
  return {
    categories: list.categories.map((category) => ({
      ...category,
      items: category.items.map((item) =>
        item.ingredientId === 5
          ? {
              ingredientId: 5,
              name: "현미밥",
              category: item.category,
              kind: "no_amount" as const,
              unit: null,
              coupangUrl: item.coupangUrl,
              coupangProduct: null,
              haveAtHome: false,
              usages: [],
            }
          : item,
      ),
    })),
  };
}

async function openShopping(
  autoCart: FakeServer["autoCart"] = {
    state: "on",
    consentVersion: "2026-12-09",
  },
  list: NonNullable<ShoppingListView["list"]> = exampleShoppingList(),
) {
  server = createFakeServer(TODAY);
  server.shopping[WEEK] = list;
  server.autoCart = autoCart;
  installFakeServer(server);
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
}

async function openSave(
  name: string,
  entry: string = COUPANG_SAVE_TEXT.entrySave,
) {
  await fireEvent.press(
    screen.getByRole("button", { name: `${name} ${entry}` }),
  );
  await screen.findByText(COUPANG_SAVE_TEXT.title(name));
}

/** 웹뷰가 이 주소로 옮겨 가 다 실림 */
async function navigate(url: string, canGoBack = true, loading = false) {
  await act(async () => {
    (webView.props.onNavigationStateChange as (state: unknown) => void)({
      url,
      loading,
      canGoBack,
    });
  });
}

async function fromPage(data: unknown, url: string) {
  await act(async () => {
    (webView.props.onMessage as (event: unknown) => void)({
      nativeEvent: { data: JSON.stringify(data), url },
    });
  });
}

/** 상품 화면이 열리고 주입 코드가 주소·로드 직후 이름을 보냄 */
async function productPage(url: string, productName: string | null) {
  await navigate(url);
  await fromPage({ v: 1, kind: "save-page", href: url, productName }, url);
}

/** 아래 판 안의 단추 (뒤에 깔린 탭 화면의 같은 이름 단추와 섞이지 않게) */
const panelButton = (name: string) =>
  within(screen.getByTestId("coupang-save-panel")).getByRole("button", {
    name,
  });

/** 막대의 "…"를 눌러 동작 시트에 보인 항목과 파괴 동작 번호 */
async function openMenu() {
  await fireEvent.press(
    within(screen.getByTestId("coupang-save-bar")).getByRole("button", {
      name: COUPANG_SAVE_TEXT.menu,
    }),
  );
  const call = jest.mocked(showOptionsSheet).mock.calls.at(-1);
  return {
    labels: call?.[0],
    destructive: call?.[2],
    pick: (label: string) =>
      act(async () => {
        call?.[1](call[0].indexOf(label));
      }),
  };
}

const posted = () =>
  webView.posted.map(
    (message) => JSON.parse(message) as Record<string, unknown>,
  );

beforeEach(() => {
  webView.posted.length = 0;
  webView.goBack = 0;
  webView.reload = 0;
  webView.mounts = 0;
  webDataStoreFake.reset();
  webDataStoreFake.signInToCoupang();
  jest.clearAllMocks();
});

describe("F3-51 6번·55.2: 저장 입구는 자동 담기가 켜진 사람만", () => {
  it("켜짐: 저장 안 한 품목은 쿠팡 상품 저장, 저장한 품목은 저장한 상품 바꾸기 (재고 확인 품목 포함, 집에 있음 칸은 없음)", async () => {
    await openShopping(undefined, savedPorkList());
    expect(
      screen.getByRole("button", { name: "목살 저장한 상품 바꾸기" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "목살 쿠팡 상품 저장" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "두부 쿠팡 상품 저장" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "다진마늘 쿠팡 상품 저장" }),
    ).toBeTruthy();
    const entry = screen.getByRole("button", { name: "두부 쿠팡 상품 저장" });
    expect(entry.props.accessibilityHint).toBe(COUPANG_SAVE_TEXT.entryHint);
  });

  it("동의 전(문구 버전 있음)도 보인다", async () => {
    await openShopping({
      state: "consent_required",
      consentVersion: "2026-12-09",
    });
    expect(
      screen.getByRole("button", { name: "목살 쿠팡 상품 저장" }),
    ).toBeTruthy();
  });

  it.each([
    ["꺼짐", { state: "off", consentVersion: "2026-12-09" }],
    ["문구 버전 없음", { state: "consent_required", consentVersion: null }],
    ["자동 담기 값이 없는 응답(심사용 계정 등)", null],
  ] as const)(
    "%s: 저장 입구와 저장을 알리는 글이 없다 (★7), 저장한 상품 열기는 그대로",
    async (_name, autoCart) => {
      await openShopping(autoCart, savedPorkList());
      expect(screen.queryByText(COUPANG_SAVE_TEXT.entrySave)).toBeNull();
      expect(screen.queryByText(COUPANG_SAVE_TEXT.entryChange)).toBeNull();
      expect(screen.queryByText(/앱 안/)).toBeNull();
      expect(screen.getByText("쿠팡에서 저장한 상품 열기")).toBeTruthy();
      expect(screen.getByText("검색으로 찾기")).toBeTruthy();
    },
  );
});

describe("F3-51 1번: 검색에서 상품을 골라 저장", () => {
  it("그 품목의 쿠팡 검색을 열고, 상품 화면에서 이 상품으로 저장 + 1개의 양 500 → 주소·양·이름 저장, 장보기 완료 알림", async () => {
    await openShopping();
    await openSave("목살");
    const porkSearch =
      exampleShoppingList().categories[0]?.items[0]?.coupangUrl;
    await waitFor(() =>
      expect(webView.props.source).toEqual({ uri: porkSearch }),
    );
    // 처음 연 화면: 뒤로 없음, 여는 중
    await navigate(SEARCH, false, true);
    expect(screen.getByText(COUPANG_SAVE_TEXT.opening)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "쿠팡 화면 뒤로" })).toBeNull();
    await navigate(SEARCH, false);
    expect(screen.getByText(COUPANG_SAVE_TEXT.notProduct)).toBeTruthy();
    // 사용자가 상품을 눌러 상품 화면으로
    await navigate(PORK, true, true);
    expect(screen.getByText(COUPANG_SAVE_TEXT.opening)).toBeTruthy();
    await navigate(PORK);
    expect(screen.getByText(COUPANG_SAVE_TEXT.readingName)).toBeTruthy();
    await fromPage(
      { v: 1, kind: "save-page", href: PORK, productName: PORK_NAME },
      PORK,
    );
    expect(screen.getByText(COUPANG_SAVE_TEXT.nowViewing)).toBeTruthy();
    expect(screen.getByText(PORK_NAME)).toBeTruthy();
    expect(screen.getByRole("button", { name: "쿠팡 화면 뒤로" })).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    expect(
      screen.getByText(COUPANG_SAVE_TEXT.amountTitleSave("목살")),
    ).toBeTruthy();
    expect(screen.getByText(COUPANG_SAVE_TEXT.amountHelp.g)).toBeTruthy();
    // 저장·바꾸기는 빈 칸에서 시작
    expect(screen.getByTestId("coupang-save-amount").props.value).toBe("");
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "500",
    );
    await fireEvent.press(panelButton("저장"));

    await screen.findByText("목살에 쿠팡 상품을 저장했습니다.");
    expect(server.coupangProductCalls).toEqual([
      {
        ingredientId: 1,
        method: "PUT",
        body: { url: PORK, unitAmount: 500, productName: PORK_NAME },
      },
    ]);
    // 누른 때 이름을 다시 읽어 달라고 했다 (Q-F50-1 기록용)
    expect(posted()).toEqual([{ v: 1, cmd: "save-reread" }]);
    // 모달이 닫혔고 장보기를 다시 읽었다
    expect(screen.queryByText(COUPANG_SAVE_TEXT.title("목살"))).toBeNull();
    expect(
      server.calls.filter((call) => call.endsWith("/shopping-list")),
    ).toHaveLength(2);
  });

  it("1개의 양이 잘못되면 보내지 않고 오류 줄 (v2 20.6·20.14 문구)", async () => {
    await openShopping();
    await openSave("목살");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.press(panelButton("저장"));
    expect(screen.getByText("1개에 든 양을 넣어 주세요.")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "1.234",
    );
    await fireEvent.press(panelButton("저장"));
    expect(screen.getByText("소수 둘째 자리까지 넣어 주세요.")).toBeTruthy();
    expect(server.coupangProductCalls).toEqual([]);
  });

  it("누른 때 이름이 로드 직후와 다르면 기록만 남기고, 저장은 로드 직후 이름으로 (Q-F50-1)", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => {});
    await openShopping();
    await openSave("목살");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "500",
    );
    let release = () => {};
    server.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await fireEvent.press(panelButton("저장"));
    await fromPage(
      { v: 1, kind: "save-name", href: PORK, productName: OTHER_NAME },
      PORK,
    );
    expect(info).toHaveBeenCalledTimes(1);
    expect(String(info.mock.calls[0]?.[1])).toContain(OTHER_NAME);
    // 저장 중: 막음 층, 머리 버튼·취소를 누를 수 없음
    expect(screen.getByTestId("coupang-save-shield")).toBeTruthy();
    expect(screen.getByText(COUPANG_SAVE_TEXT.saving)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "닫기" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    server.hold = null;
    release();
    await screen.findByText("목살에 쿠팡 상품을 저장했습니다.");
    expect(server.coupangProductCalls[0]?.body).toMatchObject({
      productName: PORK_NAME,
    });
    info.mockRestore();
  });

  it("서버 거절·닿지 못함은 판 안 실패 알림 줄, 입력값 그대로", async () => {
    await openShopping();
    await openSave("목살");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "500",
    );
    server.coupangProductReply = "invalid_product_name";
    await fireEvent.press(panelButton("저장"));
    await screen.findByText(COUPANG_SAVE_TEXT.failure.productName);
    server.coupangProductReply = "invalid_product_url";
    await fireEvent.press(panelButton("저장"));
    await screen.findByText(COUPANG_SAVE_TEXT.failure.productUrl);
    server.coupangProductReply = "network";
    await fireEvent.press(panelButton("저장"));
    await screen.findByText(COUPANG_SAVE_TEXT.failure.offline);
    server.coupangProductReply = "fail";
    await fireEvent.press(panelButton("저장"));
    await screen.findByText(COUPANG_SAVE_TEXT.failure.other);
    expect(screen.getByTestId("coupang-save-amount").props.value).toBe("500");
  });

  it("입력 중 웹뷰에서 다른 화면으로 옮기면 입력을 버린다, 취소는 판으로", async () => {
    await openShopping();
    await openSave("목살");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.press(panelButton("취소"));
    expect(screen.getByText(COUPANG_SAVE_TEXT.nowViewing)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await navigate(SEARCH);
    expect(screen.queryByTestId("coupang-save-amount")).toBeNull();
    expect(screen.getByText(COUPANG_SAVE_TEXT.notProduct)).toBeTruthy();
  });
});

describe("F3-51 2·4·5번", () => {
  it('2번: 상품 화면이 아니면 저장 단추가 없다 (55.14-3 — 이유 문장이 할 일), 저장한 상품이 없으면 "…"도 없다', async () => {
    await openShopping();
    await openSave("목살");
    await navigate(SEARCH);
    expect(screen.getByText(COUPANG_SAVE_TEXT.notProduct)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.menu }),
    ).toBeNull();
  });

  it("4번: 이름을 읽지 못하면 저장 단추가 없고 새로 고치기만", async () => {
    await openShopping();
    await openSave("목살");
    await productPage(PORK, null);
    expect(screen.getByText(COUPANG_SAVE_TEXT.nameUnread)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.reload }),
    );
    expect(webView.reload).toBe(1);
    expect(screen.getByText(COUPANG_SAVE_TEXT.readingName)).toBeTruthy();
  });

  it("4번: 상품 화면이 실렸는데 이름 메시지가 오지 않으면 기다린 뒤 이름을 읽지 못함", async () => {
    jest.useFakeTimers();
    try {
      await openShopping();
      await openSave("목살");
      await navigate(PORK);
      expect(screen.getByText(COUPANG_SAVE_TEXT.readingName)).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      expect(screen.getByText(COUPANG_SAVE_TEXT.nameUnread)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("5번: 분량 없는 살 것은 1개의 양 없이 저장된다", async () => {
    await openShopping(undefined, noAmountList());
    await openSave("현미밥");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    expect(screen.getByText(COUPANG_SAVE_TEXT.amountNotUsed)).toBeTruthy();
    expect(screen.queryByTestId("coupang-save-amount")).toBeNull();
    await fireEvent.press(panelButton("저장"));
    await screen.findByText("현미밥에 쿠팡 상품을 저장했습니다.");
    expect(server.coupangProductCalls[0]?.body).toEqual({
      url: PORK,
      unitAmount: null,
      productName: PORK_NAME,
    });
  });

  it("단위 없는 재료도 1개의 양 없이 저장된다 (v2 20.14)", async () => {
    await openShopping();
    await openSave("다진마늘");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.press(panelButton("저장"));
    await screen.findByText("다진마늘에 쿠팡 상품을 저장했습니다.");
    expect(server.coupangProductCalls[0]?.body).toMatchObject({
      unitAmount: null,
    });
  });
});

describe("55.4·55.5·55.7: 저장한 상품이 있는 품목", () => {
  it("저장한 상품 화면을 먼저 열고, 같은 상품이면 1개의 양 고치기(지금 값에서 시작)", async () => {
    await openShopping(undefined, savedPorkList());
    await openSave("목살", COUPANG_SAVE_TEXT.entryChange);
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await productPage(PORK, PORK_NAME);
    expect(screen.getByText("저장한 상품 · 1개 500 g")).toBeTruthy();
    expect(
      screen.getByLabelText(`저장한 상품, 1개 500 g, ${PORK_NAME}`),
    ).toBeTruthy();
    // 고치기·지우기는 "…" 메뉴에 (막대에 다른 단추 없음)
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.fixAmount }),
    ).toBeNull();
    const menu = await openMenu();
    expect(menu.labels).toEqual([
      COUPANG_SAVE_TEXT.fixAmount,
      COUPANG_SAVE_TEXT.remove,
    ]);
    expect(menu.destructive).toBe(1);
    await menu.pick(COUPANG_SAVE_TEXT.fixAmount);
    expect(
      screen.getByText(COUPANG_SAVE_TEXT.amountTitleFix("목살")),
    ).toBeTruthy();
    expect(screen.getByTestId("coupang-save-amount").props.value).toBe("500");
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "450",
    );
    await fireEvent.press(panelButton("저장"));
    await screen.findByText("목살의 1개의 양을 고쳤습니다.");
    expect(server.coupangProductCalls[0]?.body).toEqual({
      url: PORK,
      unitAmount: 450,
      productName: PORK_NAME,
    });
  });

  it('다른 상품이면 저장한 상품과 다른 상품 라벨과 이 상품으로 바꾸기 ("…" 없음)', async () => {
    await openShopping(undefined, savedPorkList());
    await openSave("목살", COUPANG_SAVE_TEXT.entryChange);
    await productPage(OTHER, OTHER_NAME);
    expect(screen.getByText(COUPANG_SAVE_TEXT.otherLabel)).toBeTruthy();
    expect(screen.getByText(OTHER_NAME)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.menu }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.changeThis }),
    );
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "1000",
    );
    await fireEvent.press(panelButton("저장"));
    await screen.findByText("목살의 쿠팡 상품을 바꿨습니다.");
    expect(server.coupangProductCalls[0]?.body).toEqual({
      url: OTHER,
      unitAmount: 1000,
      productName: OTHER_NAME,
    });
  });

  it('저장한 상품 지우기: "…" 메뉴 → 경고창의 지우기 → DELETE, 장보기 완료 알림. 실패는 막대의 실패 줄 + "…"(다시 지우기)', async () => {
    const alert = jest.spyOn(Alert, "alert");
    await openShopping(undefined, savedPorkList());
    await openSave("목살", COUPANG_SAVE_TEXT.entryChange);
    await navigate(SEARCH);
    server.coupangProductReply = "fail";
    const menu = await openMenu();
    // 상품 화면이 아니면 고치기 없이 지우기만
    expect(menu.labels).toEqual([COUPANG_SAVE_TEXT.remove]);
    expect(menu.destructive).toBe(0);
    await menu.pick(COUPANG_SAVE_TEXT.remove);
    expect(alert.mock.calls[0]?.[0]).toBe(COUPANG_SAVE_TEXT.removeAlert.title);
    expect(alert.mock.calls[0]?.[1]).toBe(
      COUPANG_SAVE_TEXT.removeAlert.body("목살"),
    );
    let release = () => {};
    server.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const confirm = () =>
      act(async () => {
        const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
        buttons.find((button) => button.style === "destructive")?.onPress?.();
      });
    await confirm();
    // 지우는 중: 막대에 단추 없음, 머리 닫기를 누를 수 없음
    expect(screen.getByText(COUPANG_SAVE_TEXT.removing)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: COUPANG_SAVE_TEXT.menu }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "닫기" }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    server.hold = null;
    release();
    await screen.findByText(COUPANG_SAVE_TEXT.failure.remove);
    expect(screen.queryByText(COUPANG_SAVE_TEXT.notProduct)).toBeNull();
    server.coupangProductReply = "ok";
    await (await openMenu()).pick(COUPANG_SAVE_TEXT.remove);
    await confirm();
    await screen.findByText("목살의 저장한 쿠팡 상품을 지웠습니다.");
    expect(server.coupangProductCalls.map((call) => call.method)).toEqual([
      "DELETE",
      "DELETE",
    ]);
    alert.mockRestore();
  });

  it("지우기 실패 줄은 웹뷰가 다른 화면으로 옮기면 사라진다", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await openShopping(undefined, savedPorkList());
    await openSave("목살", COUPANG_SAVE_TEXT.entryChange);
    await navigate(SEARCH);
    server.coupangProductReply = "fail";
    await (await openMenu()).pick(COUPANG_SAVE_TEXT.remove);
    await act(async () => {
      const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
      buttons.find((button) => button.style === "destructive")?.onPress?.();
    });
    await screen.findByText(COUPANG_SAVE_TEXT.failure.remove);
    await navigate(`${SEARCH}&page=2`);
    expect(screen.queryByText(COUPANG_SAVE_TEXT.failure.remove)).toBeNull();
    expect(screen.getByText(COUPANG_SAVE_TEXT.notProduct)).toBeTruthy();
    alert.mockRestore();
  });
});

describe("55.3 머리·로그인, 55.6 오류", () => {
  it("뒤로는 웹뷰가 뒤로 갈 수 있을 때만, 누르면 웹뷰가 한 화면 뒤로", async () => {
    await openShopping();
    await openSave("목살");
    await navigate(SEARCH, false);
    expect(screen.queryByRole("button", { name: "쿠팡 화면 뒤로" })).toBeNull();
    await navigate(PORK, true);
    await fireEvent.press(
      screen.getByRole("button", { name: "쿠팡 화면 뒤로" }),
    );
    expect(webView.goBack).toBe(1);
  });

  it("쿠팡 로그인이 없으면 로그인 판(저장 안내), xmark는 저장 화면을 닫는다", async () => {
    webDataStoreFake.cookies = [];
    await openShopping();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 쿠팡 상품 저장" }),
    );
    await screen.findByText(COUPANG_SIGN_IN_TEXT.lead.save);
    expect(screen.getByText(COUPANG_SIGN_IN_TEXT.title)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() =>
      expect(screen.queryByText(COUPANG_SIGN_IN_TEXT.title)).toBeNull(),
    );
    expect(server.coupangProductCalls).toEqual([]);
  });

  it("인터넷 없음: 오류 화면, 다시 불러오기는 마지막 주소로 웹뷰를 다시 연다", async () => {
    await openShopping();
    await openSave("목살");
    await navigate(PORK);
    await act(async () => {
      (webView.props.onError as (event: unknown) => void)({
        nativeEvent: { description: "offline", code: -1009 },
      });
    });
    expect(screen.getByText(COUPANG_SAVE_TEXT.offline.title)).toBeTruthy();
    const mounts = webView.mounts;
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.offline.action }),
    );
    expect(webView.mounts).toBe(mounts + 1);
    expect(webView.props.source).toEqual({ uri: PORK });
  });

  it("웹뷰가 열리지 않음: 오류 화면의 닫기는 모달을 닫는다", async () => {
    await openShopping();
    await openSave("목살");
    await act(async () => {
      (webView.props.onContentProcessDidTerminate as () => void)();
    });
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
  });

  it("입력 중 웹뷰가 끝나도 입력값을 두고 저장할 수 있다 (55.6)", async () => {
    await openShopping();
    await openSave("목살");
    await productPage(PORK, PORK_NAME);
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SAVE_TEXT.saveThis }),
    );
    await fireEvent.changeText(
      screen.getByTestId("coupang-save-amount"),
      "500",
    );
    await act(async () => {
      (webView.props.onContentProcessDidTerminate as () => void)();
    });
    expect(screen.getByTestId("coupang-save-failure")).toBeTruthy();
    expect(screen.getByTestId("coupang-save-amount").props.value).toBe("500");
    await fireEvent.press(panelButton("저장"));
    await screen.findByText("목살에 쿠팡 상품을 저장했습니다.");
  });
});

describe("55.5: 키보드가 올라와 입력 판이 그 위에 붙으면 아래 안전 영역을 비우지 않는다", () => {
  afterEach(() => {
    insets.bottom = 0;
  });

  it("1개의 양 입력 판: 키보드가 내려가 있으면 12 + 34, 올라오면 12", async () => {
    insets.bottom = 34;
    const shown: (() => void)[] = [];
    const addListener = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((event, listener) => {
        if (event === "keyboardWillShow") shown.push(listener as () => void);
        return { remove: () => {} } as ReturnType<typeof Keyboard.addListener>;
      });
    const panelPadding = () =>
      StyleSheet.flatten(
        screen.getByTestId("cart-run-bottom-panel").props.style,
      ).paddingBottom;
    await openShopping(undefined, savedPorkList());
    await openSave("목살", COUPANG_SAVE_TEXT.entryChange);
    await productPage(PORK, PORK_NAME);
    expect(panelPadding()).toBe(8 + 34); // 한 줄 막대, 키보드 내려감
    const menu = await openMenu();
    await menu.pick(COUPANG_SAVE_TEXT.fixAmount);
    expect(panelPadding()).toBe(12 + 34);
    // BUG-RA-5: 판 내용 높이 한도는 키보드가 내려가 있을 때만 창 높이 × 0.5 (55.3 표)
    const panelMax = () =>
      StyleSheet.flatten(screen.getByTestId("coupang-save-panel").props.style)
        .maxHeight;
    expect(panelMax()).toBe(Dimensions.get("window").height * 0.5);
    await act(async () => {
      for (const listener of shown) listener();
    });
    expect(panelPadding()).toBe(12);
    expect(panelMax()).toBeUndefined();
    addListener.mockRestore();
  });
});
