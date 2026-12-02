import {
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { exampleShoppingList } from "./testing/shopping-fixtures";

// 기기에 기억하는 파일 (보던 주, 쿠팡 "열어봄"). 테스트마다 비운다.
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
  }
  return { File, Paths: { document: "doc" }, __files: files };
});
const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

// 창 크기. 큰 글자 테스트만 fontScale을 바꾼다
const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));

jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

const APP_DIR = "./src/app";
let server: FakeServer;

function useServer(today: string) {
  server = createFakeServer(today);
  installFakeServer(server);
}

/** 장보기 탭으로 바로 연다 */
async function openShopping() {
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  // 장보기 머리말 첫 줄 (`이번 주 · 11.30(월) ~ 12.6(일) …`). 식단 탭의 주 상태 줄과 겹치지 않게 날짜 범위까지 본다
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
}

beforeEach(() => {
  storedFiles.clear();
  jest.clearAllMocks();
});

/** 상시 재고에서 뺀 맛술을 채소·양념 묶음의 보통 줄 뒤·재고 확인 앞에 넣은 목록 (api-v3 6.5) */
function withMatsul(extra: Partial<ShoppingItemView> = {}) {
  const list = exampleShoppingList();
  const matsul = {
    ingredientId: 40,
    name: "맛술",
    category: "veg_seasoning",
    kind: "no_amount",
    unit: null,
    coupangUrl: "https://www.coupang.com/np/search?q=%EB%A7%9B%EC%88%A0",
    coupangProduct: null,
    haveAtHome: false,
    usages: [
      {
        date: "2026-12-02",
        weekday: "wed",
        slot: "lunch",
        recipeName: "제육볶음 + 밥",
        twoMeals: false,
        amount: null,
      },
    ],
    ...extra,
  } as ShoppingItemView;
  return {
    ...list,
    categories: list.categories.map((category) =>
      category.category === "veg_seasoning"
        ? { ...category, items: [matsul, ...category.items] }
        : category,
    ),
  };
}

describe("F3-24 분량 없는 살 것 줄 (design-v3 40.4)", () => {
  it("1번: 이름 + 둘째 줄 분량 없음 · 상시 재고에서 뺀 재료, 살 양 자리에 0·null 없음, 살 것에 센다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = withMatsul();
    await openShopping();
    const row = screen.getByTestId("shopping-item-40");
    expect(row).toHaveTextContent(
      /^맛술˅분량 없음 · 상시 재고에서 뺀 재료쿠팡에서 찾기/,
    );
    expect(row).not.toHaveTextContent(/null|0개|\(\)|재고 확인/);
    expect(
      screen.getByRole("button", {
        name: "맛술, 분량 없음, 상시 재고에서 뺀 재료, 합산 내역",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("살 것 5 · 재고 확인 2 · 집에 있음 0"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", {
        name: "맛술, 분량 없음, 상시 재고에서 뺀 재료, 합산 내역",
      }),
    );
    expect(screen.getByText("수 점심 · 제육볶음 + 밥")).toBeOnTheScreen();
  });

  it("집에 있음이면 오른쪽 글자 분량 없음", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = withMatsul({ haveAtHome: true });
    await openShopping();
    expect(screen.getByTestId("at-home-40")).toHaveTextContent(
      /맛술분량 없음$/,
    );
  });

  it("상품을 저장했으면 버튼 아래 줄과 힌트가 저장한 상품 · 1개 담으면 됩니다 (40.4, v2 3.10)", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = withMatsul({
      coupangProduct: {
        url: "https://www.coupang.com/vp/products/1",
        unitAmount: null,
        fillQuantity: 1,
      },
    } as Partial<ShoppingItemView>);
    await openShopping();
    const row = within(screen.getByTestId("shopping-item-40"));
    expect(row.getByText("저장한 상품 · 1개 담으면 됩니다")).toBeOnTheScreen();
    expect(
      row.getByRole("button", { name: "맛술 쿠팡에서 저장한 상품 열기" }).props
        .accessibilityHint,
    ).toBe("쿠팡 앱이나 Safari에서 열립니다. 1개 담으면 됩니다");
  });
});
