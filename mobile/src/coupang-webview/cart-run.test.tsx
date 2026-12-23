import * as Haptics from "expo-haptics";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { AccessibilityInfo, StyleSheet } from "react-native";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import type { MobileCartPart } from "../../../extension/src/mobile-cart/mobile-cart-step.ts";
import { exampleShoppingList } from "../shopping/testing/shopping-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import { color } from "../theme/tokens";
import { CART_RUN_TEXT, STOP_NOTICE } from "./cart-run-text";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";
import {
  PRODUCT,
  STOCK_ID,
  stockCartExample,
  withItems,
} from "./testing/stock-cart-example";

// F3-48 (design-v3 54.4~54.9) ㉮: 장보기의 "모두 담기"에서 담는 화면까지. 웹뷰는 대역이고, 웹뷰가 보내는 결과를 흉내 낸다.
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
// 품목 사이 간격을 0으로 (실제 값은 use-cart-run.test.tsx가 본다)
jest.mock("../../../extension/src/cart-timing.ts", () => ({
  ...jest.requireActual<typeof import("../../../extension/src/cart-timing.ts")>(
    "../../../extension/src/cart-timing.ts",
  ),
  CART_BETWEEN_ITEMS_MS: { min: 0, max: 0 },
}));

type Props = Record<string, unknown>;

/** 네이티브 웹뷰 대신: 받은 prop과 앱이 보낸 명령을 남긴다 */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const state = { props: null as Props | null, posted: [] as string[] };
  function WebView({ ref, ...props }: Props & { ref?: unknown }) {
    state.props = props;
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: () => {},
      postMessage: (message: string) => state.posted.push(message),
    }));
    return <View testID="coupang-web-view" />;
  }
  return { __state: state, WebView };
});
const webView = jest.requireMock("react-native-webview").__state as {
  props: Props;
  posted: string[];
};

const APP_DIR = "./src/app";
const TODAY = "2026-12-02";
let server: FakeServer;

const PORK = "https://www.coupang.com/vp/products/7001";
const TOFU = "https://www.coupang.com/vp/products/7002";
const PORK_NAME = "곰곰 국내산 돼지 목살 구이용 500g";

/** 목살(500 g 상품 2개, 이름 있음)·두부(1모 상품 2개, 이름 없이 저장한 옛 상품 — A-1)에 상품을 저장해 둔 목록 */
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

async function openCartRun(list = savedList()) {
  server = createFakeServer(TODAY);
  server.shopping["2026-11-30"] = list;
  server.autoCart = { state: "on", consentVersion: "2026-12-09" };
  installFakeServer(server);
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
  await pressAllCart();
}

/** 장보기의 "모두 담기"를 눌러 ① 확인을 연다 (대상 수는 목록에 따라) */
async function pressAllCart() {
  await fireEvent.press(
    screen.getByRole("button", { name: /^모두 담기 \(\d+\)$/ }),
  );
  await screen.findByText(/^장바구니에 \d+개 품목을 담을까요\?$/);
}

const posted = () =>
  webView.posted.map(
    (message) => JSON.parse(message) as Record<string, unknown>,
  );
const lastRunId = () =>
  String(
    posted()
      .filter((command) => command.cmd === "cart-run")
      .at(-1)?.runId,
  );

async function fromPage(data: unknown, url: string) {
  await act(async () => {
    (webView.props.onMessage as (event: unknown) => void)({
      nativeEvent: { data: JSON.stringify(data), url },
    });
  });
}

/** 지금 상품 화면이 준비되고 한 품목을 끝낸다 */
async function cartItem(
  url: string,
  parts: MobileCartPart[],
  noCartParts = false,
  openedName: string | null = url === PORK ? PORK_NAME : "국산콩 두부 2모",
) {
  await waitFor(() => expect(webView.props.source).toEqual({ uri: url }));
  await fromPage({ v: 1, kind: "cart-ready", href: url }, url);
  await fromPage(
    {
      v: 1,
      kind: "cart-outcome",
      runId: lastRunId(),
      outcome: {
        kind: "done",
        openedName,
        parts,
        sizeNotChosen: false,
        notTried: [],
      },
      plan: [],
      sizeNames: [],
      noCartParts,
    },
    url,
  );
}

const added = (count: number): MobileCartPart => ({
  size: null,
  count,
  bundle: null,
  result: "added",
});

async function startCart() {
  await fireEvent.press(
    screen.getByRole("button", { name: CART_RUN_TEXT.start }),
  );
}

const cartedFile = () => storedFiles.get("doc/coupang-carted-today.json");

beforeEach(() => {
  storedFiles.clear();
  webView.posted.length = 0;
  webDataStoreFake.reset();
  webDataStoreFake.signInToCoupang();
  jest.clearAllMocks();
});

describe("F3-48 1번·54.5 ① 확인", () => {
  it("대상 품목·계산값에서 시작, 사는 양, 다른 기기 안내, 주의 (서버를 한 번 다시 읽은 뒤)", async () => {
    await openCartRun();
    expect(screen.getByText("목살")).toBeTruthy();
    expect(screen.getByLabelText("사는 양 1,000 g")).toBeTruthy();
    expect(screen.getByLabelText("사는 양 2모")).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.otherDevice)).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.caution)).toBeTruthy();
    expect(screen.getByText(/^빠지는 품목: /)).toBeTruthy();
  });

  it("±와 직접 치기: 둘째 줄·제목·이번에 뺌, 잘못된 값이면 담기 시작이 막히고 첫 잘못된 칸으로", async () => {
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 하나 늘리기" }),
    );
    expect(screen.getByLabelText("사는 양 1,500 g · 원래 2개")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "두부 하나 줄이기" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "두부 하나 줄이기" }),
    );
    expect(screen.getByLabelText("이번에 뺌 · 원래 2모")).toBeTruthy();
    expect(screen.getByText("장바구니에 1개 품목을 담을까요?")).toBeTruthy();
    expect(screen.getByText(/이번에 뺌 1\./)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("목살 담을 개수"), "1.5");
    expect(screen.getByText("소수 없이 넣어 주세요.")).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.blockedByInvalid)).toBeTruthy();
    await startCart();
    expect(webDataStoreFake.checkCalls).toBe(0);
    // 잘못된 값에서 +는 마지막으로 맞았던 값(3)에서
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 하나 늘리기" }),
    );
    expect(screen.getByLabelText("목살 담을 개수").props.value).toBe("4");
  });

  it("모두 0이면 '이번에 담을 품목이 없습니다'와 막는 안내(inkMuted)", async () => {
    await openCartRun();
    await fireEvent.changeText(screen.getByLabelText("목살 담을 개수"), "0");
    await fireEvent.changeText(screen.getByLabelText("두부 담을 개수"), "0");
    expect(screen.getByText(CART_RUN_TEXT.confirmNothing)).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.blockedByZero)).toBeTruthy();
  });

  it("취소: 모달을 닫고 아무것도 담지 않는다", async () => {
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByText("장바구니에 2개 품목을 담을까요?")).toBeNull(),
    );
    expect(cartedFile()).toBeUndefined();
  });
});

describe("F3-48 3·5·9·11번 — 담는 동안과 결과", () => {
  it("차례로 담고 결과(✓, 장바구니 안내·열기), 닫으면 장보기를 다시 읽고 같은 날은 대상이 아니다", async () => {
    await openCartRun();
    const callsBefore = server.calls.length;
    await startCart();
    await waitFor(() => expect(screen.getByText("담는 중 1 / 2")).toBeTruthy());
    expect(
      screen.getByRole("button", { name: CART_RUN_TEXT.stop }),
    ).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.progressNotice)).toBeTruthy();
    // 진행 한 줄 (55.14-3): 끝 줄임, VoiceOver는 전체
    expect(screen.getByLabelText("담는 중 1 / 2 · 목살 · 2개")).toBeTruthy();
    // 웹뷰 위 막음 층 (VoiceOver에서도 웹뷰 내용을 숨긴다 — 그래서 숨은 요소까지 찾는다)
    expect(
      screen.getByTestId("cart-run-shield", { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(screen.queryByTestId("coupang-web-view")).toBeNull();
    await cartItem(PORK, [added(2)]);
    await waitFor(() => expect(screen.getByText("담는 중 2 / 2")).toBeTruthy());
    await cartItem(TOFU, [{ ...added(2), bundle: { size: 2, unit: "모" } }]);

    await screen.findByText("✓ 2개 담음");
    expect(screen.getByText("목살 · 2개")).toBeTruthy();
    expect(screen.getByText("두부 · 2모 묶음 1개")).toBeTruthy();
    // 이름 없이 저장한 두부는 처음 담음 (F3-50 5번, 54.8)
    expect(
      screen.getByText(
        "처음 담은 상품: 국산콩 두부 2모. 맞는 상품인지 장바구니에서 확인해 주세요.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.cartNote)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: CART_RUN_TEXT.openCart }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: CART_RUN_TEXT.resume }),
    ).toBeNull();
    // 담는 동안 서버에 요청을 보내지 않았고(11번), 결과를 보일 때 처음 담은 두부의 이름만 기억한다 (B3-55 3번)
    await waitFor(() =>
      expect(server.rememberedNames).toEqual([
        {
          ingredientId: 2,
          body: { url: TOFU, productName: "국산콩 두부 2모" },
        },
      ]),
    );
    expect(server.calls.slice(callsBefore)).toEqual([
      "POST /api/ingredients/2/coupang-product/name",
    ]);
    // 담은 기록: 이 아이폰, 그날 (9번)
    expect(JSON.parse(cartedFile() ?? "{}")).toEqual({
      today: TODAY,
      ingredientIds: [1, 2],
    });

    // 머리 xmark와 아래 단추가 같은 "닫기"다 (54.8)
    const closes = screen.getAllByRole("button", { name: CART_RUN_TEXT.close });
    expect(closes).toHaveLength(2);
    await fireEvent.press(closes[1] as (typeof closes)[number]);
    await screen.findByText("오늘 담을 품목을 모두 담았습니다.");
    expect(server.calls.length).toBeGreaterThan(callsBefore);
  });

  it("멈추기: 멈추는 중 → 결과 '멈춤', 남은 품목 담기는 남은 품목만 이번에 쓴 개수로", async () => {
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: "두부 하나 늘리기" }),
    );
    await startCart();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await fromPage({ v: 1, kind: "cart-ready", href: PORK }, PORK);
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.stop }),
    );
    expect(screen.getByText(CART_RUN_TEXT.stopping)).toBeTruthy();
    expect(posted().at(-1)).toMatchObject({ cmd: "cart-stop" });
    await fromPage(
      {
        v: 1,
        kind: "cart-outcome",
        runId: lastRunId(),
        outcome: { kind: "stopped", done: [], openedName: PORK_NAME },
        plan: [],
        sizeNames: [],
        noCartParts: false,
      },
      PORK,
    );
    await screen.findByText("0개 담음 · 2개 남음");
    expect(screen.getByText("목살 멈춤")).toBeTruthy();
    expect(screen.queryByText(CART_RUN_TEXT.cartNote)).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.resume }),
    );
    await screen.findByText("장바구니에 2개 품목을 담을까요?");
    expect(screen.getByLabelText("두부 담을 개수").props.value).toBe("3");
  });
});

describe("품절 건너뛰기 (design-v3 54.8, stack-v2 E.15.18 (바))", () => {
  it("첫 품목이 품절이면 건너뛰고 다음 품목을 담는다 — 첫 줄 ✓ 없음·'1개 품절', 덧붙임 줄, 진동 warning, 담은 기록·남은 품목 담기 없음", async () => {
    await openCartRun();
    await startCart();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await fromPage({ v: 1, kind: "cart-ready", href: PORK }, PORK);
    await fromPage(
      {
        v: 1,
        kind: "cart-outcome",
        runId: lastRunId(),
        outcome: { kind: "sold_out", openedName: PORK_NAME },
        plan: [],
        sizeNames: [],
        noCartParts: true,
      },
      PORK,
    );
    await cartItem(TOFU, [added(2)]);

    await screen.findByText("1개 담음 · 1개 품절");
    // 첫 줄 앞 ✓ 없음 (품절이 있으면 모두 담음이 아니다). 줄 앞 ✓는 담은 두부 줄의 표시
    expect(screen.queryByText(/^✓ \d+개 담음/)).toBeNull();
    expect(screen.getByText("목살 · 품절이라 담지 않음")).toBeTruthy();
    expect(
      screen.getByText(
        "다른 상품은 장보기의 검색으로 찾기에서 골라 담아 주세요.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("두부 · 2모")).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
    expect(
      screen.queryByRole("button", { name: CART_RUN_TEXT.resume }),
    ).toBeNull();
    // 품절 목살은 담은 기록에 없다 (같은 날 다시 모두 담기 대상)
    expect(JSON.parse(cartedFile() ?? "{}")).toEqual({
      today: TODAY,
      ingredientIds: [2],
    });
  });
});

describe("F3-48 4·7번·54.9 — 멈춘 이유", () => {
  it("한 품목 실패: 그 자리에서 멈추고 남은 품목은 실패에서 멈춤, 남은 품목 담기는 있다", async () => {
    await openCartRun();
    await startCart();
    await cartItem(PORK, [{ ...added(2), result: "quantity_mismatch" }]);
    await screen.findByText("0개 담음 · 1개 실패 · 1개 남음");
    expect(
      screen.getByText("목살 수량이 2개로 들어가지 않아 담지 않았습니다."),
    ).toBeTruthy();
    expect(screen.getByText("두부 실패에서 멈춤")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: CART_RUN_TEXT.resume }),
    ).toBeTruthy();
    expect(cartedFile()).toBeUndefined();
  });

  it("F3-50 2번: 저장한 상품과 다른 상품이 열림 — 그 자리에서 멈추고 열린 이름 그대로, 다시 저장 안내 (알림 줄 없음)", async () => {
    await openCartRun();
    await startCart();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await fromPage({ v: 1, kind: "cart-ready", href: PORK }, PORK);
    expect(posted().at(-1)).toMatchObject({
      cmd: "cart-run",
      item: { savedName: PORK_NAME },
    });
    await fromPage(
      {
        v: 1,
        kind: "cart-outcome",
        runId: lastRunId(),
        outcome: { kind: "other_product", openedName: "아크릴 호실 문패" },
        plan: [],
        sizeNames: [],
        noCartParts: false,
      },
      PORK,
    );
    await screen.findByText("0개 담음 · 1개 실패 · 1개 남음");
    expect(
      screen.getByText("목살 저장한 상품과 다른 상품이 열려 담지 않았습니다."),
    ).toBeTruthy();
    expect(screen.getByText("열린 상품: 아크릴 호실 문패")).toBeTruthy();
    expect(
      screen.getByText(
        "상품이 바뀌었으면 장보기에서 저장한 상품 바꾸기로 다시 저장해 주세요.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("두부 실패에서 멈춤")).toBeTruthy();
    expect(cartedFile()).toBeUndefined();
    expect(server.rememberedNames).toEqual([]);
  });

  it("F3-50 4번: 이름을 읽지 못함 — 담지 않고 직접 확인 안내", async () => {
    await openCartRun();
    await startCart();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await fromPage({ v: 1, kind: "cart-ready", href: PORK }, PORK);
    await fromPage(
      {
        v: 1,
        kind: "cart-outcome",
        runId: lastRunId(),
        outcome: { kind: "other_product", openedName: null },
        plan: [],
        sizeNames: [],
        noCartParts: false,
      },
      PORK,
    );
    await screen.findByText("목살 상품 이름을 읽지 못해 담지 않았습니다.");
    expect(
      screen.getByText("상품 화면에서 직접 확인하고 담아 주세요."),
    ).toBeTruthy();
  });

  it("담는 도중 로그인 화면으로 넘어감: 막힘 알림 줄, 남은 품목 담기 없음", async () => {
    await openCartRun();
    await startCart();
    await cartItem(PORK, [added(2)]);
    await waitFor(() => expect(webView.props.source).toEqual({ uri: TOFU }));
    await act(async () => {
      (webView.props.onNavigationStateChange as (state: unknown) => void)({
        url: "https://login.coupang.com/login/login.pang",
      });
    });
    await screen.findByText(STOP_NOTICE.blocked?.text ?? "");
    expect(
      screen.getByText(
        "두부 쿠팡이 상품 화면을 보여 주지 않아 담지 않았습니다.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: CART_RUN_TEXT.resume }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: CART_RUN_TEXT.openCart }),
    ).toBeTruthy();
  });

  it("첫 품목 전 인터넷 없음: 담기 전 실패 화면, 돌아가기 → ① 확인", async () => {
    await openCartRun();
    await startCart();
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
    await act(async () => {
      (webView.props.onError as (event: unknown) => void)({
        nativeEvent: { description: "offline", code: -1009 },
      });
    });
    await screen.findByText("인터넷에 연결되어 있지 않습니다");
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.back }),
    );
    await screen.findByText("장바구니에 2개 품목을 담을까요?");
  });
});

describe("F3-47 1번·54.6 — 쿠팡 로그인 판", () => {
  it("CT_AT 없음: 로그인 판(안내 띠·쿠팡 로그인 화면), xmark로 돌아가면 알림 줄과 개수 그대로", async () => {
    webDataStoreFake.reset();
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 하나 늘리기" }),
    );
    await startCart();
    await screen.findByText(COUPANG_SIGN_IN_TEXT.title);
    expect(screen.getByText(COUPANG_SIGN_IN_TEXT.lead.cart)).toBeTruthy();
    expect(webView.props.source).toEqual({
      uri: "https://login.coupang.com/login/login.pang",
    });
    await fireEvent.press(
      screen.getByRole("button", { name: COUPANG_SIGN_IN_TEXT.closeLabel }),
    );
    await screen.findByText(COUPANG_SIGN_IN_TEXT.notSignedIn);
    expect(screen.getByLabelText("목살 담을 개수").props.value).toBe("3");
    expect(cartedFile()).toBeUndefined();
  });

  it("로그인을 마치면(주소 변화 + CT_AT) 바로 담기 시작", async () => {
    webDataStoreFake.reset();
    await openCartRun();
    await startCart();
    await screen.findByText(COUPANG_SIGN_IN_TEXT.title);
    const navigate = (url: string) =>
      act(async () => {
        (webView.props.onNavigationStateChange as (state: unknown) => void)({
          url,
        });
      });
    await navigate("https://login.coupang.com/login/login.pang");
    webDataStoreFake.signInToCoupang();
    await navigate("https://www.coupang.com/");
    await screen.findByText("담는 중 1 / 2");
    await waitFor(() => expect(webView.props.source).toEqual({ uri: PORK }));
  });
});

describe("F3-43 C-21 개수 바꾸기 (앱 웹뷰 담기 확인)", () => {
  const cartRunCommands = () =>
    posted().filter((command) => command.cmd === "cart-run");

  it("1번: 목살 2 → 1로 줄여 담으면 주입에 개수 1을 보내고 결과 '목살 · 1개'. 담는 동안 서버 요청에 개수가 없다", async () => {
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 하나 줄이기" }),
    );
    expect(screen.getByLabelText("사는 양 500 g · 원래 2개")).toBeTruthy();
    const callsBefore = server.calls.length;
    await startCart();
    await waitFor(() => expect(cartRunCommands()).toHaveLength(0));
    await cartItem(PORK, [added(1)]);
    await cartItem(TOFU, [{ ...added(2), bundle: { size: 2, unit: "모" } }]);
    await screen.findByText("✓ 2개 담음");
    expect(screen.getByText("목살 · 1개")).toBeTruthy();
    expect(
      cartRunCommands().map(
        (command) => (command.item as { count: number }).count,
      ),
    ).toEqual([1, 2]);
    // 서버에는 결과 때 이름 기억 하나뿐 (개수를 보내지 않는다)
    await waitFor(() => expect(server.rememberedNames).toHaveLength(1));
    expect(server.calls.slice(callsBefore)).toEqual([
      "POST /api/ingredients/2/coupang-product/name",
    ]);
  });

  it("2번: 바꾼 값은 남지 않는다 — 닫고 다시 열거나, 담고 다음 날 다시 열면 계산값. 기기 파일은 담은 기록(품목 번호)뿐", async () => {
    await openCartRun();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 하나 줄이기" }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByText(/품목을 담을까요/)).toBeNull(),
    );
    await pressAllCart();
    expect(screen.getByLabelText("목살 담을 개수").props.value).toBe("2");

    await fireEvent.changeText(screen.getByLabelText("목살 담을 개수"), "1");
    await startCart();
    await cartItem(PORK, [added(1)]);
    await cartItem(TOFU, [{ ...added(2), bundle: { size: 2, unit: "모" } }]);
    await screen.findByText("✓ 2개 담음");
    // 담기 쪽이 기기에 남긴 것은 그날 담은 품목 번호뿐 — 어느 파일에도 개수가 없다
    for (const content of storedFiles.values()) {
      expect(content).not.toMatch(/count/i);
    }
    expect(JSON.parse(cartedFile() ?? "{}")).toEqual({
      today: TODAY,
      ingredientIds: [1, 2],
    });
    const closes = screen.getAllByRole("button", { name: CART_RUN_TEXT.close });
    await fireEvent.press(closes[1] as (typeof closes)[number]);
    await screen.findByText("오늘 담을 품목을 모두 담았습니다.");
    // 다음 날(그날 기록이 없음)이면 계산값으로 다시 시작
    storedFiles.clear();
    await fireEvent(screen.getByTestId("shopping-screen"), "refresh");
    await screen.findByRole("button", { name: "모두 담기 (2)" });
    await pressAllCart();
    expect(screen.getByLabelText("목살 담을 개수").props.value).toBe("2");
  });

  it("3번: 두부를 0으로 두면 담지 않고 '이번에 뺌', 같은 날 다시 열면 두부가 계산값으로 대상", async () => {
    await openCartRun();
    await fireEvent.changeText(screen.getByLabelText("두부 담을 개수"), "0");
    expect(screen.getByLabelText("이번에 뺌 · 원래 2모")).toBeTruthy();
    await startCart();
    await cartItem(PORK, [added(2)]);
    await screen.findByText("✓ 1개 담음");
    expect(screen.getByText(/이번에 뺌 1\./)).toBeTruthy();
    expect(
      cartRunCommands().map(
        (command) => (command.item as { count: number }).count,
      ),
    ).toEqual([2]);
    const closes = screen.getAllByRole("button", { name: CART_RUN_TEXT.close });
    await fireEvent.press(closes[1] as (typeof closes)[number]);
    await screen.findByRole("button", { name: "모두 담기 (1)" });
    await pressAllCart();
    expect(screen.getByLabelText("두부 담을 개수").props.value).toBe("2");
    expect(screen.queryByLabelText("목살 담을 개수")).toBeNull();
  });

  it("4번 경계: 99는 받고 100·−1·1.5·빈칸·글자는 문구, 0에서 −·99에서 +는 눌리지 않는다", async () => {
    await openCartRun();
    const field = () => screen.getByLabelText("목살 담을 개수");
    await fireEvent.changeText(field(), "99");
    expect(
      screen.getByRole("button", { name: "목살 하나 늘리기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    for (const [text, error] of [
      ["100", "0부터 99까지 넣어 주세요."],
      ["-1", "0부터 99까지 넣어 주세요."],
      ["1.5", "소수 없이 넣어 주세요."],
      ["", "개수를 넣어 주세요. 이번에 빼려면 0을 넣어 주세요."],
      ["두개", "숫자로 넣어 주세요."],
    ] as const) {
      await fireEvent.changeText(field(), text);
      // 빈칸 문구는 칸을 떠난 뒤에만 (20.15)
      if (text === "") await fireEvent(field(), "blur");
      expect(screen.getByText(error)).toBeTruthy();
      expect(screen.getByText(CART_RUN_TEXT.blockedByInvalid)).toBeTruthy();
    }
    await startCart();
    expect(webDataStoreFake.checkCalls).toBe(0);
    await fireEvent.changeText(field(), "0");
    expect(
      screen.getByRole("button", { name: "목살 하나 줄이기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it("6·8번: 분량 없는 살 것은 개수만(3으로 바꾸면 3을 넣음), 재고 확인·저장 안 한 품목은 확인에 없다", async () => {
    const RICE = "https://www.coupang.com/vp/products/7020";
    const list = savedList();
    const withRice = {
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
                coupangProduct: {
                  url: RICE,
                  unitAmount: null,
                  productName: "햇반 현미밥 210g",
                  fillQuantity: 1,
                },
                haveAtHome: false,
                usages: [],
              }
            : item,
        ),
      })),
    };
    await openCartRun(withRice);
    expect(screen.getByText("장바구니에 3개 품목을 담을까요?")).toBeTruthy();
    expect(screen.getByLabelText("사는 양 1개")).toBeTruthy();
    // 재고 확인(단백질 파우더·다진마늘)·저장 안 한 품목(계란)은 줄이 없다
    for (const name of ["계란", "단백질 파우더", "다진마늘"]) {
      expect(screen.queryByLabelText(`${name} 담을 개수`)).toBeNull();
    }
    await fireEvent.changeText(screen.getByLabelText("현미밥 담을 개수"), "3");
    expect(screen.getByLabelText("사는 양 3개 · 원래 1개")).toBeTruthy();
    await startCart();
    await cartItem(PORK, [added(2)]);
    await cartItem(TOFU, [{ ...added(2), bundle: { size: 2, unit: "모" } }]);
    await waitFor(() => expect(webView.props.source).toEqual({ uri: RICE }));
    await fromPage({ v: 1, kind: "cart-ready", href: RICE }, RICE);
    await waitFor(() => expect(cartRunCommands()).toHaveLength(3));
    const rice = cartRunCommands().at(-1)?.item as {
      count: number;
      itemUnit: string | null;
    };
    expect(rice).toMatchObject({ count: 3, itemUnit: null });
  });

  it("9번: 확인에서 개수를 바꿔도 장보기의 'n개 담으면 됩니다' 줄은 서버 값 그대로", async () => {
    await openCartRun();
    await fireEvent.changeText(screen.getByLabelText("목살 담을 개수"), "5");
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByText(/품목을 담을까요/)).toBeNull(),
    );
    expect(
      screen.getByText("저장한 상품 1개 500 g · 2개 담으면 됩니다"),
    ).toBeTruthy();
  });
});

describe("F3-73 바-11 재고 확인 줄 (design-v2 20.15, design-v3 54.2·54.5·54.8·54.19)", () => {
  const cartRunCommands = () =>
    posted().filter((command) => command.cmd === "cart-run");
  const LINE_EXAMPLE =
    "빠지는 품목: 재고 확인 4, 집에 있음 1, 이미 담은 품목 1.";
  const STOCK_ONLY_HINT =
    "지금 담을 수 있는 것은 재고 확인 품목뿐입니다. 떨어진 것이 있으면 골라 담을 수 있습니다.";

  /** 계산 예 장보기를 연다. carted: 오늘 이 아이폰에서 담은 품목 (계산 예는 올리브유) */
  async function openShopping(
    list = stockCartExample(),
    carted: number[] = [STOCK_ID.oliveOil],
  ) {
    storedFiles.set(
      "doc/coupang-carted-today.json",
      JSON.stringify({ today: TODAY, ingredientIds: carted }),
    );
    server = createFakeServer(TODAY);
    server.shopping["2026-11-30"] = list;
    server.autoCart = { state: "on", consentVersion: "2026-12-09" };
    installFakeServer(server);
    await renderRouter(APP_DIR, { initialUrl: "/shopping" });
    await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
  }

  /** 단추 이름(수 있음·없음)으로 눌러 ① 확인을 연다 */
  async function pressNamed(name: string) {
    await fireEvent.press(screen.getByRole("button", { name }));
    await screen.findByTestId("cart-confirm");
  }

  const field = (name: string) => screen.getByLabelText(`${name} 담을 개수`);
  const plus = (name: string) =>
    fireEvent.press(
      screen.getByRole("button", { name: `${name} 하나 늘리기` }),
    );
  const minus = (name: string) =>
    fireEvent.press(
      screen.getByRole("button", { name: `${name} 하나 줄이기` }),
    );
  const nameColor = (name: string) =>
    StyleSheet.flatten(screen.getByText(name).props.style).color;
  const closeResult = async () => {
    const closes = screen.getAllByRole("button", { name: CART_RUN_TEXT.close });
    await fireEvent.press(closes[1] as (typeof closes)[number]);
  };

  it("1·8·10번: 계산 예 — 제목 2, 일반 묶음 뒤 재고 확인 묶음(머리말·김치 0·단백질 파우더 0·꼬리말), 빠지는 품목, 새 다른 기기 안내", async () => {
    await openShopping();
    expect(screen.getByRole("button", { name: "모두 담기 (2)" })).toBeTruthy();
    expect(screen.queryByTestId("all-cart-hint")).toBeNull();
    await pressNamed("모두 담기 (2)");
    expect(screen.getByText("장바구니에 2개 품목을 담을까요?")).toBeTruthy();
    expect(field("목살").props.value).toBe("2");
    expect(field("두부").props.value).toBe("4");
    expect(field("김치").props.value).toBe("0");
    expect(field("단백질 파우더").props.value).toBe("0");
    // 차례: 목살 → 두부 → 머리말 → 김치 → 단백질 파우더 → 꼬리말 → 빠지는 품목
    const order = [
      "목살",
      "두부",
      CART_RUN_TEXT.stockHeader,
      "김치",
      "단백질 파우더",
      CART_RUN_TEXT.stockFooter,
      LINE_EXAMPLE,
    ];
    const texts = screen
      .getAllByText(/.+/)
      .map((node) => node.props.children)
      .filter((text): text is string => order.includes(text as string));
    expect(texts).toEqual(order);
    expect(
      screen.getByText(
        "떨어진 품목만 개수를 올려 주세요. 1개는 저장한 상품 하나입니다.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("header", { name: CART_RUN_TEXT.stockHeader }),
    ).toBeTruthy();
    expect(screen.getAllByText("담지 않음")).toHaveLength(2);
    expect(screen.queryByText(/원래 0/)).toBeNull();
    // 0인 줄의 이름은 흐리다 (일반 줄의 0과 같은 흐림)
    expect(nameColor("김치")).toBe(color.light.inkMuted);
    expect(nameColor("목살")).toBe(color.light.ink);
    expect(
      screen.getByRole("button", { name: "김치 하나 줄이기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(field("김치").props.accessibilityHint).toBe("재고 확인, 담지 않음");
    // 8번: 상품 없는 다진마늘, 소금·후추와 집에 있음 고추장, 오늘 담은 올리브유는 줄이 없고 뒤 안내 문장이 없다
    for (const name of ["다진마늘", "소금·후추", "고추장", "올리브유"]) {
      expect(screen.queryByLabelText(`${name} 담을 개수`)).toBeNull();
    }
    expect(screen.getByText(LINE_EXAMPLE)).toBeTruthy();
    // 10번
    expect(
      screen.getByText(
        "다른 기기에서 오늘 담은 품목은 여기에서 알 수 없습니다. 이미 담았다면 0으로 두세요.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/0으로 바꿔 빼 주세요/)).toBeNull();
  });

  it("2번: 그대로 담기 시작 — 김치·단백질 파우더 화면을 열지 않고, 결과 ✓ 2개 담음·재고 확인 4", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await startCart();
    await cartItem(PRODUCT.pork, [added(2)]);
    await cartItem(PRODUCT.tofu, [added(4)]);
    await screen.findByText("✓ 2개 담음");
    expect(screen.getByText(LINE_EXAMPLE)).toBeTruthy();
    expect(screen.queryByText(/^김치/)).toBeNull();
    expect(screen.queryByText(/^단백질 파우더/)).toBeNull();
    expect(cartRunCommands()).toHaveLength(2);
    expect(webView.props.source).toEqual({ uri: PRODUCT.tofu });
    // 0으로 둔 재고 확인 줄은 담은 기록에 없다 (7번)
    expect(JSON.parse(cartedFile() ?? "{}")).toEqual({
      today: TODAY,
      ingredientIds: [STOCK_ID.oliveOil, 1, 2],
    });
  });

  it("3번: + 한 번이면 1(스쿱과 상관없음), 사는 양 1개, 제목 3, 재고 확인 3, VoiceOver — 되돌린 0은 처음 0과 같다", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await plus("김치");
    expect(field("김치").props.value).toBe("1");
    expect(screen.getByLabelText("사는 양 1개")).toBeTruthy();
    expect(field("김치").props.accessibilityHint).toBe(
      "재고 확인, 사는 양 1개",
    );
    expect(nameColor("김치")).toBe(color.light.ink);
    expect(screen.getByText("장바구니에 3개 품목을 담을까요?")).toBeTruthy();
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 3, 집에 있음 1, 이미 담은 품목 1.",
      ),
    ).toBeTruthy();
    expect(announce).toHaveBeenLastCalledWith("김치 1개");
    await plus("단백질 파우더");
    expect(field("단백질 파우더").props.value).toBe("1");
    expect(screen.getAllByLabelText("사는 양 1개")).toHaveLength(2);
    await plus("김치");
    expect(field("김치").props.value).toBe("2");
    expect(screen.getByLabelText("사는 양 2개")).toBeTruthy();
    await minus("김치");
    await minus("김치");
    expect(field("김치").props.value).toBe("0");
    expect(announce).toHaveBeenLastCalledWith("김치 담지 않음");
    expect(field("김치").props.accessibilityHint).toBe("재고 확인, 담지 않음");
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 3, 집에 있음 1, 이미 담은 품목 1.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "김치 하나 줄이기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    announce.mockRestore();
  });

  it("4번: 김치 1로 담기 — 김치 주소를 열고 개수 1(크기·1개의 양 없음), 결과 ✓ 3개 담음·김치 · 1개·재고 확인 3", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await plus("김치");
    await startCart();
    await cartItem(PRODUCT.pork, [added(2)]);
    await cartItem(PRODUCT.tofu, [added(4)]);
    await cartItem(PRODUCT.kimchi, [added(1)], false, "김치 상품");
    await screen.findByText("✓ 3개 담음");
    expect(cartRunCommands().at(-1)?.item).toMatchObject({
      count: 1,
      cartUnit: "개",
      itemUnit: null,
      unitAmount: null,
      savedName: "김치 상품",
    });
    expect(screen.getByText("김치 · 1개")).toBeTruthy();
    expect(screen.getByLabelText("김치, 담음, 1개")).toBeTruthy();
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 3, 집에 있음 1, 이미 담은 품목 1.",
      ),
    ).toBeTruthy();
    // 묶음 옵션은 n = 올린 값으로 일반 품목과 같다
    expect(
      cartRunCommands().map(
        (command) => (command.item as { count: number }).count,
      ),
    ).toEqual([2, 4, 1]);
  });

  it("C-40 둘째 줄 조각: 앞말 / 수량 / · 원래 — 조각 끝 공백 하나, 이으면 둘째 줄 글, 줄 하나로 읽는다", async () => {
    await openCartRun();
    const piecesOf = (line: string) => {
      const element = screen.getByLabelText(line);
      expect(element.props.accessible).toBe(true);
      return within(element)
        .getAllByText(/./)
        .map((piece) => piece.props.children as string);
    };
    expect(piecesOf("사는 양 2모")).toEqual(["사는 양 ", "2모"]);
    // SE 기본 크기에서 `· 원래 2` / `개`로 끊기던 단계 (BUG-QA310-2)
    await fireEvent.changeText(screen.getByLabelText("목살 담을 개수"), "10");
    expect(piecesOf("사는 양 5,000 g · 원래 2개")).toEqual([
      "사는 양 ",
      "5,000 g ",
      "· 원래 2개",
    ]);
    await fireEvent.changeText(screen.getByLabelText("두부 담을 개수"), "0");
    const excluded = piecesOf("이번에 뺌 · 원래 2모");
    expect(excluded).toEqual(["이번에 뺌 ", "· 원래 2모"]);
    // 줄 바꿈 막는 글자는 넣지 않는다 (54.5, v2 1.5 예외)
    expect(excluded.join("")).not.toMatch(/[\u00a0\u2060\u202f]/);
    expect(
      screen.getByLabelText("목살 담을 개수").props.accessibilityHint,
    ).toBe("사는 양 5,000 g, 원래 2개");
  });

  it("5번: 경계 — 99는 받고, 잘못된 값 문구(빈칸만 재고 확인 줄 문구), 모두 0이면 시작하지 않음", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await fireEvent.changeText(field("김치"), "99");
    expect(
      screen.getByRole("button", { name: "김치 하나 늘리기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByLabelText("사는 양 99개")).toBeTruthy();
    for (const [text, error] of [
      ["100", "0부터 99까지 넣어 주세요."],
      ["-1", "0부터 99까지 넣어 주세요."],
      ["1.5", "소수 없이 넣어 주세요."],
      ["", "개수를 넣어 주세요. 담지 않으려면 0을 넣어 주세요."],
      ["두개", "숫자로 넣어 주세요."],
    ] as const) {
      await fireEvent.changeText(field("김치"), text);
      if (text === "") await fireEvent(field("김치"), "blur");
      expect(screen.getByText(error)).toBeTruthy();
      expect(screen.getByText(CART_RUN_TEXT.blockedByInvalid)).toBeTruthy();
    }
    await startCart();
    expect(webDataStoreFake.checkCalls).toBe(0);
    // 일반 줄과 재고 확인 줄이 모두 0: 일반 줄이 있으면 "이번에 담을 품목이 없습니다"
    await fireEvent.changeText(field("김치"), "0");
    await fireEvent.changeText(field("목살"), "0");
    await fireEvent.changeText(field("두부"), "0");
    expect(screen.getByText(CART_RUN_TEXT.confirmNothing)).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.blockedByZero)).toBeTruthy();
    await startCart();
    expect(webDataStoreFake.checkCalls).toBe(0);
  });

  it("6번: 고추장 집에 있음은 줄 없이 집에 있음 1, 체크를 풀면 0인 줄로 있고 재고 확인 5", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    expect(screen.queryByLabelText("고추장 담을 개수")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("cart-confirm")).toBeNull(),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", { name: "고추장 집에 있음" }),
    );
    await waitFor(() =>
      expect(
        server.shopping["2026-11-30"]?.categories
          .flatMap((category) => category.items)
          .find((item) => item.ingredientId === STOCK_ID.gochujang)?.haveAtHome,
      ).toBe(false),
    );
    await pressNamed("모두 담기 (2)");
    expect(field("고추장").props.value).toBe("0");
    expect(
      screen.getByText("빠지는 품목: 재고 확인 5, 이미 담은 품목 1."),
    ).toBeTruthy();
  });

  it("7번: 김치 1로 담은 뒤 같은 날 — 수 없는 모두 담기, 단백질 파우더 0 하나, 이미 담은 품목 4. 다음 날 올리브유가 0인 줄로", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await plus("김치");
    await startCart();
    await cartItem(PRODUCT.pork, [added(2)]);
    await cartItem(PRODUCT.tofu, [added(4)]);
    await cartItem(PRODUCT.kimchi, [added(1)], false, "김치 상품");
    await screen.findByText("✓ 3개 담음");
    await closeResult();
    await screen.findByText(STOCK_ONLY_HINT);
    await pressNamed("모두 담기");
    expect(screen.getByText(CART_RUN_TEXT.confirmStockOnly)).toBeTruthy();
    expect(screen.queryByLabelText("김치 담을 개수")).toBeNull();
    expect(field("단백질 파우더").props.value).toBe("0");
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 3, 집에 있음 1, 이미 담은 품목 4.",
      ),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("cart-confirm")).toBeNull(),
    );
    // 다음 날 (그날 기록이 없음): 올리브유·김치도 0인 줄로 다시 있다
    storedFiles.clear();
    await fireEvent(screen.getByTestId("shopping-screen"), "refresh");
    await pressNamed("모두 담기 (2)");
    expect(field("올리브유").props.value).toBe("0");
    expect(field("김치").props.value).toBe("0");
  });

  it("7번: 재고 확인 줄이 '확인 필요'로 끝나면 같은 날 다시 대상이 아니다", async () => {
    await openShopping(
      withItems(stockCartExample(), (item) =>
        item.ingredientId === 1 || item.ingredientId === 2
          ? { ...item, haveAtHome: true }
          : item,
      ),
    );
    await pressNamed("모두 담기");
    await plus("김치");
    await startCart();
    await cartItem(
      PRODUCT.kimchi,
      [{ ...added(1), result: "unconfirmed" }],
      false,
      "김치 상품",
    );
    await screen.findByText("0개 담음 · 1개 실패");
    await closeResult();
    await screen.findByText(STOCK_ONLY_HINT);
    await pressNamed("모두 담기");
    expect(screen.queryByLabelText("김치 담을 개수")).toBeNull();
    expect(field("단백질 파우더").props.value).toBe("0");
  });

  it("9번: 올린 값은 남지 않는다 — 닫고 다시 열거나 김치 앞에서 멈춘 뒤 다시 열면 0, 기기 파일·서버 요청에 개수가 없다", async () => {
    await openShopping();
    await pressNamed("모두 담기 (2)");
    await plus("김치");
    await plus("김치");
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.cancel }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("cart-confirm")).toBeNull(),
    );
    await pressNamed("모두 담기 (2)");
    expect(field("김치").props.value).toBe("0");

    await plus("김치");
    await plus("김치");
    const callsBefore = server.calls.length;
    await startCart();
    await cartItem(PRODUCT.pork, [added(2)]);
    await waitFor(() =>
      expect(webView.props.source).toEqual({ uri: PRODUCT.tofu }),
    );
    await fromPage(
      { v: 1, kind: "cart-ready", href: PRODUCT.tofu },
      PRODUCT.tofu,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.stop }),
    );
    await fromPage(
      {
        v: 1,
        kind: "cart-outcome",
        runId: lastRunId(),
        outcome: { kind: "stopped", done: [], openedName: "국산콩 두부 1모" },
        plan: [],
        sizeNames: [],
        noCartParts: false,
      },
      PRODUCT.tofu,
    );
    await screen.findByText("1개 담음 · 2개 남음");
    expect(screen.getByText("김치 멈춤")).toBeTruthy();
    // 담는 동안·결과까지 서버에 보낸 요청이 없다 (개수를 보내지 않음)
    expect(server.calls.slice(callsBefore)).toEqual([]);
    await closeResult();
    for (const content of storedFiles.values()) {
      expect(content).not.toMatch(/count/i);
    }
    await screen.findByRole("button", { name: "모두 담기 (1)" });
    await pressNamed("모두 담기 (1)");
    expect(field("김치").props.value).toBe("0");
  });

  it("11번 둘째: 목살·두부 집에 있음 — 수 없는 모두 담기와 한 줄, 재고 확인 줄만(제목·막는 안내), 김치 1이면 김치만 담는다", async () => {
    await openShopping(
      withItems(stockCartExample(), (item) =>
        item.ingredientId === 1 || item.ingredientId === 2
          ? { ...item, haveAtHome: true }
          : item,
      ),
    );
    const button = screen.getByRole("button", { name: "모두 담기" });
    expect(button.props.accessibilityState).not.toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId("all-cart-hint").props.children).toBe(
      STOCK_ONLY_HINT,
    );
    await pressNamed("모두 담기");
    expect(screen.getByText(CART_RUN_TEXT.confirmStockOnly)).toBeTruthy();
    expect(screen.queryByLabelText("목살 담을 개수")).toBeNull();
    expect(field("김치").props.value).toBe("0");
    expect(field("단백질 파우더").props.value).toBe("0");
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 4, 집에 있음 3, 이미 담은 품목 1.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.blockedByStockZero)).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.otherDevice)).toBeTruthy();
    await startCart();
    expect(webDataStoreFake.checkCalls).toBe(0);
    expect(screen.getByText(CART_RUN_TEXT.confirmStockOnly)).toBeTruthy();
    await plus("김치");
    expect(screen.getByText("장바구니에 1개 품목을 담을까요?")).toBeTruthy();
    expect(screen.queryByText(CART_RUN_TEXT.blockedByStockZero)).toBeNull();
    await startCart();
    await cartItem(PRODUCT.kimchi, [added(1)], false, "김치 상품");
    await screen.findByText("✓ 1개 담음");
    expect(cartRunCommands()).toHaveLength(1);
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 3, 집에 있음 3, 이미 담은 품목 1.",
      ),
    ).toBeTruthy();
  });

  it("11번 셋째: 목살·두부 오늘 담음 — 막히지 않고 재고 확인 줄만, 이미 담은 품목 3", async () => {
    await openShopping(stockCartExample(), [1, 2, STOCK_ID.oliveOil]);
    expect(screen.getByTestId("all-cart-hint").props.children).toBe(
      STOCK_ONLY_HINT,
    );
    await pressNamed("모두 담기");
    expect(screen.getByText(CART_RUN_TEXT.confirmStockOnly)).toBeTruthy();
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 4, 집에 있음 1, 이미 담은 품목 3.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(CART_RUN_TEXT.blockedByStockZero)).toBeTruthy();
  });

  it("11번 넷째: 상시 재고 상품만 저장한 계정 — 누를 수 있고 뒤 안내 문장이 붙는다", async () => {
    await openShopping(
      withItems(stockCartExample(), (item) =>
        item.ingredientId === 1 || item.ingredientId === 2
          ? { ...item, coupangProduct: null }
          : item,
      ),
    );
    expect(screen.getByTestId("all-cart-hint").props.children).toBe(
      STOCK_ONLY_HINT,
    );
    await pressNamed("모두 담기");
    expect(screen.getByText(CART_RUN_TEXT.confirmStockOnly)).toBeTruthy();
    expect(
      screen.getByText(
        "빠지는 품목: 재고 확인 4, 상품을 저장하지 않은 품목 2, 집에 있음 1, 이미 담은 품목 1. 상품을 저장하지 않은 품목은 장보기 품목의 쿠팡 버튼으로 열어 직접 담아 주세요.",
      ),
    ).toBeTruthy();
  });

  it.each([
    [
      "상시 재고 상품만 저장, 김치·단백질 파우더도 집에 있음",
      [1, 2],
      [STOCK_ID.kimchi, STOCK_ID.powder],
      "오늘 담을 품목을 모두 담았습니다.",
    ],
    [
      "거기서 올리브유도 집에 있음",
      [1, 2],
      [STOCK_ID.kimchi, STOCK_ID.powder, STOCK_ID.oliveOil],
      "지금 담을 품목이 없습니다.",
    ],
    [
      "일반·상시 재고 모두 저장한 상품이 없음",
      [
        1,
        2,
        STOCK_ID.kimchi,
        STOCK_ID.powder,
        STOCK_ID.gochujang,
        STOCK_ID.oliveOil,
      ],
      [],
      "상품을 저장한 품목이 없습니다. 품목의 쿠팡 상품 저장을 먼저 해 주세요.",
    ],
  ])(
    "11번 다섯째 (%s): 모두 담기 (0) 누를 수 없음과 한 줄, 확인이 열리지 않는다",
    async (_, unsaved: readonly number[], home: readonly number[], hint) => {
      await openShopping(
        withItems(stockCartExample(), (item) => ({
          ...item,
          coupangProduct: unsaved.includes(item.ingredientId)
            ? null
            : item.coupangProduct,
          haveAtHome: home.includes(item.ingredientId) || item.haveAtHome,
        })),
      );
      const button = screen.getByRole("button", { name: "모두 담기 (0)" });
      expect(button.props.accessibilityState).toMatchObject({ disabled: true });
      expect(screen.getByTestId("all-cart-hint").props.children).toBe(hint);
      await fireEvent.press(button);
      expect(screen.queryByTestId("cart-confirm")).toBeNull();
    },
  );
});
