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

jest.mock("expo-file-system", () => ({
  File: class {
    get exists() {
      return false;
    }
    create() {}
    textSync() {
      return "";
    }
    writeSync() {}
  },
  Paths: { document: "doc" },
}));

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

const APP_DIR = "./src/app";
let server: FakeServer;
const SOY_ID = 7;

const USAGE_A = {
  date: "2026-12-02",
  weekday: "wed",
  slot: "lunch",
  recipeName: "제육볶음 + 밥",
  twoMeals: false,
  amount: null,
  amountBlank: true,
} as const;
const USAGE_C = {
  date: "2026-12-03",
  weekday: "thu",
  slot: "dinner",
  recipeName: "닭가슴살 간장조림",
  twoMeals: false,
  amount: 20,
} as const;

/** 채소·양념 묶음 맨 앞에 간장 품목을 넣은 목록 */
function withSoy(item: Partial<ShoppingItemView>) {
  const list = exampleShoppingList();
  const soy = {
    ingredientId: SOY_ID,
    name: "간장",
    category: "veg_seasoning",
    coupangUrl: "https://www.coupang.com/np/search?q=%EA%B0%84%EC%9E%A5",
    coupangProduct: null,
    haveAtHome: false,
    ...item,
  } as ShoppingItemView;
  return {
    ...list,
    categories: list.categories.map((category) =>
      category.category === "veg_seasoning"
        ? { ...category, items: [soy, ...category.items] }
        : category,
    ),
  };
}

async function openShopping() {
  await renderRouter(APP_DIR, { initialUrl: "/shopping" });
  await screen.findByText(/ · \d+\.\d+\(월\) ~ /);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-69 4번 장보기의 분량 빈 레시피 표시 (design-v3 58.7-6)", () => {
  it("일부만 빔: 살 양 20 ml와 분량 빈 레시피 줄, 펼치면 그 줄에 분량 빔", async () => {
    server = createFakeServer("2026-12-02");
    server.shopping["2026-11-30"] = withSoy({
      kind: "quantity",
      unit: "ml",
      neededAmount: 20,
      purchase: { amount: 20, packs: null },
      blankAmountRecipeNames: ["제육볶음 + 밥"],
      usages: [USAGE_A, USAGE_C],
    } as Partial<ShoppingItemView>);
    installFakeServer(server);
    await openShopping();
    const row = within(screen.getByTestId(`shopping-item-${SOY_ID}`));
    expect(row.getByText("20 ml")).toBeOnTheScreen();
    expect(
      row.getByText(
        "분량 빈 레시피가 있어 실제보다 적을 수 있습니다: 제육볶음 + 밥",
      ),
    ).toBeOnTheScreen();
    const head = screen.getByRole("button", {
      name: "간장 20 ml, 분량 빈 레시피가 있어 실제보다 적을 수 있습니다, 제육볶음 + 밥, 합산 내역",
    });
    await fireEvent.press(head);
    expect(
      row.getByText("수 점심 · 제육볶음 + 밥 · 분량 빔"),
    ).toBeOnTheScreen();
    expect(
      row.getByText("목 저녁 · 닭가슴살 간장조림 · 20 ml"),
    ).toBeOnTheScreen();
  });

  it("모두 빔: 살 양이 없고 이름만 보이는 줄, '분량 없음' 줄 대신 분량 빈 레시피 줄", async () => {
    server = createFakeServer("2026-12-02");
    server.shopping["2026-11-30"] = withSoy({
      kind: "no_amount",
      unit: null,
      blankAmountRecipeNames: ["제육볶음 + 밥"],
      usages: [USAGE_A],
    } as Partial<ShoppingItemView>);
    installFakeServer(server);
    await openShopping();
    const row = screen.getByTestId(`shopping-item-${SOY_ID}`);
    expect(
      within(row).getByText(
        "분량 빈 레시피만 있어 양을 셀 수 없습니다: 제육볶음 + 밥",
      ),
    ).toBeOnTheScreen();
    expect(row).not.toHaveTextContent(/분량 없음|null|0 ml/);
    expect(
      screen.getByRole("button", {
        name: "간장, 분량 빈 레시피만 있어 양을 셀 수 없습니다, 제육볶음 + 밥, 합산 내역",
      }),
    ).toBeOnTheScreen();
  });

  it("모두 빔 품목을 집에 있음으로 옮기면 오른쪽 끝 글자 분량 빔", async () => {
    server = createFakeServer("2026-12-02");
    server.shopping["2026-11-30"] = withSoy({
      kind: "no_amount",
      unit: null,
      haveAtHome: true,
      blankAmountRecipeNames: ["제육볶음 + 밥"],
      usages: [USAGE_A],
    } as Partial<ShoppingItemView>);
    installFakeServer(server);
    await openShopping();
    expect(
      within(screen.getByTestId(`at-home-${SOY_ID}`)).getByText("분량 빔"),
    ).toBeOnTheScreen();
  });
});
