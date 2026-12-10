import {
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
import {
  AUTO_CART_CONSENT_TEXT,
  AUTO_CART_UPDATE_APP_TEXT,
} from "./auto-cart-consent-text";

// F3-49 (design-v3 54.2 단추·54.3 동의 시트). 서버는 B3-54가 앱 세션에 줄 `autoCart` 모양을 흉내 낸다.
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
// 켜진 사람이 누르면 담기 모달(F3-48)이 열린다 — 네이티브 웹뷰·화면 켜 두기는 흉내만
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: () => <View testID="coupang-web-view" /> };
});

const APP_DIR = "./src/app";
const HINT = "처음 한 번 쿠팡 자동 담기 안내를 읽고 동의하면 담을 수 있습니다.";
let server: FakeServer;

/** 예시 목록에서 목살·두부에 상품을 저장해 둔 목록 (대상 2) */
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
                url: `https://www.coupang.com/vp/products/${item.ingredientId}`,
                unitAmount: null,
                fillQuantity: 1,
              },
            }
          : item,
      ),
    })),
  };
}

function useServer(autoCart: FakeServer["autoCart"]) {
  server = createFakeServer("2026-12-02");
  server.shopping["2026-11-30"] = savedList();
  server.autoCart = autoCart;
  installFakeServer(server);
}

async function openShopping() {
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
}

const shoppingReads = () =>
  server.calls.filter((call) => call.includes("/shopping-list")).length;

async function pressAllCart(name: RegExp | string = "모두 담기") {
  await fireEvent.press(screen.getByRole("button", { name }));
}

beforeEach(() => {
  storedFiles.clear();
  jest.clearAllMocks();
});

describe("54.2 모두 담기 단추가 보이는 조건 (B3-54 autoCart)", () => {
  it.each([
    ["지금 서버(칸 없음)", null],
    ["꺼짐", { state: "off", consentVersion: "2026-12-09" }],
    [
      "동의 필요 + 문구 버전 없음",
      { state: "consent_required", consentVersion: null },
    ],
  ] as const)("%s: 단추와 한 줄이 없다 (★7)", async (_, autoCart) => {
    useServer(autoCart);
    await openShopping();
    expect(screen.queryByRole("button", { name: /모두 담기/ })).toBeNull();
    expect(screen.queryByText(/자동 담기/)).toBeNull();
  });

  it("동의 필요 + 버전 있음: 수 없는 '모두 담기'와 한 줄. 장보기를 열기만 해서는 동의 시트가 뜨지 않는다 (1번)", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    expect(screen.getByRole("button", { name: "모두 담기" })).toBeOnTheScreen();
    expect(screen.getByText(HINT)).toBeOnTheScreen();
    expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull();
  });

  it("켜짐: 대상 수(저장했고 집에 있음 아님), 집에 있음을 바꾸면 바로 바뀐다", async () => {
    useServer({ state: "on", consentVersion: "2026-12-09" });
    await openShopping();
    expect(
      screen.getByRole("button", { name: "모두 담기 (2)" }),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("checkbox", { name: "목살 집에 있음" }),
    );
    expect(
      await screen.findByRole("button", { name: "모두 담기 (1)" }),
    ).toBeOnTheScreen();
  });

  it("켜짐·저장한 상품 없음: (0) 누를 수 없음 + 이유", async () => {
    useServer({ state: "on", consentVersion: "2026-12-09" });
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    expect(
      screen.getByRole("button", { name: "모두 담기 (0)" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "상품을 저장한 품목이 없습니다. 품목의 쿠팡 상품 저장을 먼저 해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("켜짐·오늘 이 아이폰에서 모두 담음: (0) + 오늘 모두 담았다는 줄 (공통 사실 3)", async () => {
    useServer({ state: "on", consentVersion: "2026-12-09" });
    storedFiles.set(
      "doc/coupang-carted-today.json",
      JSON.stringify({ today: "2026-12-02", ingredientIds: [1, 2] }),
    );
    await openShopping();
    expect(
      screen.getByRole("button", { name: "모두 담기 (0)" }),
    ).toBeDisabled();
    expect(
      screen.getByText("오늘 담을 품목을 모두 담았습니다."),
    ).toBeOnTheScreen();
  });

  it("어제 담은 기록은 오늘 대상에서 빼지 않는다", async () => {
    useServer({ state: "on", consentVersion: "2026-12-09" });
    storedFiles.set(
      "doc/coupang-carted-today.json",
      JSON.stringify({ today: "2026-12-01", ingredientIds: [1, 2] }),
    );
    await openShopping();
    expect(
      screen.getByRole("button", { name: "모두 담기 (2)" }),
    ).toBeOnTheScreen();
  });

  it("장보기를 읽으면 상태를 기억해 둔다 (54.10 로그아웃 경고창)", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    expect(storedFiles.get("doc/auto-cart-state.json")).toBe(
      JSON.stringify("consent_required"),
    );
  });
});

describe("F3-49 동의 시트 (54.3)", () => {
  it("1번: 누르면 장보기를 한 번 다시 읽고 동의 시트 — 글은 확정 문구 그대로", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    const before = shoppingReads();
    await pressAllCart();
    const sheet = await screen.findByTestId("auto-cart-consent-sheet");
    expect(shoppingReads()).toBe(before + 1);

    const text = AUTO_CART_CONSENT_TEXT;
    expect(screen.getByText(text.title)).toBeOnTheScreen();
    expect(within(sheet).getByText(text.intro)).toBeOnTheScreen();
    for (const pieces of text.items) {
      expect(
        within(sheet).getByText(pieces.map((piece) => piece.text).join("")),
      ).toBeOnTheScreen();
    }
    expect(within(sheet).getByText(text.note)).toBeOnTheScreen();
    expect(
      within(sheet).getByText(
        '자동 담기는 내 쿠팡 계정으로 상품 화면을 열고, 수량을 채우고, "장바구니 담기"를 대신 누릅니다.',
      ),
    ).toBeOnTheScreen();
    expect(
      within(sheet).getByText(
        "쿠팡 이용약관은 허락 없이 자동화된 수단으로 쿠팡을 이용하는 것을 금지하는 것으로 알려져 있습니다. 자동 담기를 쓰면 쿠팡이 내 쿠팡 계정의 이용을 제한하거나 정지할 수 있습니다. 집밥은 쿠팡의 허락을 받지 않았습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "위험을 알고 동의" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "동의하지 않음" }),
    ).toBeOnTheScreen();
  });

  it("1번: 동의하지 않음이면 닫히고 서버에 아무것도 가지 않으며, 다음에 누르면 다시 묻는다", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하지 않음" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull(),
    );
    expect(server.autoCartConsentVersions).toEqual([]);

    await pressAllCart();
    expect(
      await screen.findByTestId("auto-cart-consent-sheet"),
    ).toBeOnTheScreen();
  });

  it("1번: 위험을 알고 동의 → 앱에 든 버전을 보내고, 닫힌 뒤 장보기를 다시 읽고 담기 확인(54.5)이 열린다", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    const before = shoppingReads();
    await fireEvent.press(
      screen.getByRole("button", { name: "위험을 알고 동의" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull(),
    );
    expect(server.autoCartConsentVersions).toEqual(["2026-12-09"]);
    expect(shoppingReads()).toBe(before + 1);
    // 동의 뒤 바로 담기 확인(54.5)이 열린다 (장보기는 그 아래에 가려짐)
    expect(await screen.findByTestId("cart-confirm")).toBeOnTheScreen();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it("2번: 이미 같은 버전에 동의한 사람(서버 on)은 묻지 않는다", async () => {
    useServer({ state: "on", consentVersion: "2026-12-09" });
    await openShopping();
    await pressAllCart("모두 담기 (2)");
    expect(await screen.findByTestId("cart-confirm")).toBeOnTheScreen();
    expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull();
    expect(server.autoCartConsentVersions).toEqual([]);
  });

  it("3번: 그사이 꺼졌으면 누른 뒤 다시 읽은 목록에서 단추가 사라지고 알림 (자동 담기 낱말 없음)", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    server.autoCart = { state: "off", consentVersion: "2026-12-09" };
    await pressAllCart();
    expect(
      await screen.findByText(
        "지금은 이 기능을 쓸 수 없습니다. 목록을 새로 불러왔습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /모두 담기/ })).toBeNull();
    expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull();
  });

  it("3번: 시트에서 동의했는데 403(그사이 꺼짐)이면 시트를 닫고 꺼진 모양으로", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    server.autoCartConsentReply = "auto_cart_disabled";
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    await fireEvent.press(
      screen.getByRole("button", { name: "위험을 알고 동의" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull(),
    );
    expect(
      await screen.findByText(
        "지금은 이 기능을 쓸 수 없습니다. 목록을 새로 불러왔습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /모두 담기/ })).toBeNull();
  });

  it("4번: 서버 버전이 앱보다 새것이면 '앱을 업데이트해 주세요'(닫기만)", async () => {
    useServer({ state: "consent_required", consentVersion: "2027-01-05" });
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    expect(screen.getByText(AUTO_CART_UPDATE_APP_TEXT.title)).toBeOnTheScreen();
    expect(screen.getByText(AUTO_CART_UPDATE_APP_TEXT.body)).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "위험을 알고 동의" }),
    ).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() =>
      expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull(),
    );
    expect(server.autoCartConsentVersions).toEqual([]);
  });

  it("4번: 문구 버전이 올라 서버가 400이면 '앱을 업데이트해 주세요'로 바뀐다", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    server.autoCartConsentReply = "invalid_input";
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    await fireEvent.press(
      screen.getByRole("button", { name: "위험을 알고 동의" }),
    );
    expect(
      await screen.findByText(AUTO_CART_UPDATE_APP_TEXT.title),
    ).toBeOnTheScreen();
  });

  it.each([
    [
      "network",
      "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
    ],
    ["fail", "동의를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요."],
  ] as const)(
    "5번: %s 실패는 시트 안 알림 줄, 다시 누를 수 있다",
    async (reply, text) => {
      useServer({ state: "consent_required", consentVersion: "2026-12-09" });
      server.autoCartConsentReply = reply;
      await openShopping();
      await pressAllCart();
      await screen.findByTestId("auto-cart-consent-sheet");
      await fireEvent.press(
        screen.getByRole("button", { name: "위험을 알고 동의" }),
      );
      expect(await screen.findByText(text)).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "위험을 알고 동의" }),
      ).toBeEnabled();
      expect(screen.getByTestId("auto-cart-consent-sheet")).toBeOnTheScreen();
    },
  );

  it("5번: 401이면 앱의 로그인 끝남 처리(로그인 화면)", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    await pressAllCart();
    await screen.findByTestId("auto-cart-consent-sheet");
    server.unauthenticated = true;
    await fireEvent.press(
      screen.getByRole("button", { name: "위험을 알고 동의" }),
    );
    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
  });

  it("누른 뒤 다시 읽기가 실패하면 단추는 그대로, 단추 아래 실패 알림", async () => {
    useServer({ state: "consent_required", consentVersion: "2026-12-09" });
    await openShopping();
    server.failShopping = true;
    await pressAllCart();
    expect(
      await screen.findByText(
        "목록을 새로 불러오지 못해 담기를 시작하지 않았습니다. 잠시 뒤 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "모두 담기" })).toBeOnTheScreen();
    expect(screen.queryByTestId("auto-cart-consent-sheet")).toBeNull();
  });
});
