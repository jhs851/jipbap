import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { exampleShoppingList } from "../shopping/testing/shopping-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import { CART_RUN_TEXT } from "./cart-run-text";

// F3-54 7번 ㉮: 꺼진 사람·심사용 계정(자동 담기 상태 없음)은 앱의 모든 탭을 지나도 웹뷰 라이브러리를 한 번도
// 불러오지 않는다(load-native-web-view.ts). 그래서 15/15에서 웹뷰가 어떻게 실패해도 그 화면은 웹뷰 넣기 전과 같다.
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(),
}));

type Loads = { mockWebViewLoads: number; mockWebViewMounts: number };
const counts = globalThis as unknown as Loads;
counts.mockWebViewLoads = 0;
counts.mockWebViewMounts = 0;

/** 라이브러리를 불러오면(대역 공장이 돌면) 세고, 부품이 그려지면 센다 */
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const shared = globalThis as unknown as {
    mockWebViewLoads: number;
    mockWebViewMounts: number;
  };
  shared.mockWebViewLoads += 1;
  function WebView({ ref }: { ref?: unknown }) {
    React.useEffect(() => {
      shared.mockWebViewMounts += 1;
    }, []);
    React.useImperativeHandle(ref, () => ({
      injectJavaScript: () => {},
      postMessage: () => {},
      goBack: () => {},
      reload: () => {},
    }));
    return <View testID="coupang-web-view" />;
  }
  return { WebView };
});

const APP_DIR = "./src/app";
const TODAY = "2026-12-02";
const WEEK = "2026-11-30";
let server: FakeServer;

/** 목살·두부에 상품을 저장해 둔 목록 (켜진 사람이면 "모두 담기"·바꾸기 입구가 있을 자리) */
function savedList(): NonNullable<ShoppingListView["list"]> {
  const list = exampleShoppingList();
  return {
    categories: list.categories.map((category) => ({
      ...category,
      items: category.items.map((item) =>
        item.ingredientId === 1 || item.ingredientId === 2
          ? {
              ...item,
              coupangProduct: {
                url: `https://www.coupang.com/vp/products/700${item.ingredientId}`,
                unitAmount: item.ingredientId === 1 ? 500 : 1,
                productName: null,
                fillQuantity: 2,
              },
            }
          : item,
      ),
    })),
  };
}

function serveList(autoCart: FakeServer["autoCart"]) {
  server = createFakeServer(TODAY);
  server.shopping[WEEK] = savedList();
  server.autoCart = autoCart;
  installFakeServer(server);
}

/** 탭 화면 하나를 그리고 서버 읽기가 끝날 때까지 */
async function visit(url: string) {
  await renderRouter(APP_DIR, { initialUrl: url });
  await act(async () => {});
  await act(async () => {});
}

const TAB_URLS = [
  "/",
  "/shopping",
  "/recipes",
  "/settings",
  "/settings/account",
] as const;

beforeEach(() => {
  webDataStoreFake.reset();
  webDataStoreFake.signInToCoupang();
});

describe("F3-54 7번: 웹뷰를 그리지 않는 사람은 웹뷰 라이브러리를 불러오지 않는다", () => {
  it.each([
    ["꺼진 사람", { state: "off", consentVersion: "2026-12-09" }],
    ["심사용 계정(자동 담기 상태 없음)", null],
  ] as const)("%s: 모든 탭을 지나도 0번", async (_name, autoCart) => {
    serveList(autoCart);
    for (const url of TAB_URLS) {
      await visit(url);
    }
    expect(counts.mockWebViewLoads).toBe(0);
    expect(counts.mockWebViewMounts).toBe(0);
  });

  // 대조: 이 검사가 실제로 잡는지 — 켜진 사람이 담기를 시작하면 그때 처음 불러온다
  it("대조: 켜진 사람은 담기를 시작할 때 처음 불러온다", async () => {
    serveList({ state: "on", consentVersion: "2026-12-09" });
    await visit("/shopping");
    await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
    expect(counts.mockWebViewLoads).toBe(0);
    await fireEvent.press(
      screen.getByRole("button", { name: "모두 담기 (2)" }),
    );
    await screen.findByText("장바구니에 2개 품목을 담을까요?");
    expect(counts.mockWebViewLoads).toBe(0);
    await fireEvent.press(
      screen.getByRole("button", { name: CART_RUN_TEXT.start }),
    );
    await screen.findByText("담는 중 1 / 2");
    await waitFor(() => expect(counts.mockWebViewLoads).toBe(1));
    expect(counts.mockWebViewMounts).toBe(1);
  });
});
