import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Linking } from "react-native";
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
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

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

function checkOf(name: string) {
  return screen.getByRole("checkbox", { name: `${name} 집에 있음` });
}

beforeEach(() => {
  storedFiles.clear();
  jest.clearAllMocks();
});

describe("F2-08 1번 (v1 F-06) 장보기 목록", () => {
  it("1번: 세 묶음과 어느 주인지, 품목마다 쿠팡 버튼", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    expect(
      screen.getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
    ).toBeOnTheScreen();
    for (const title of ["단백질", "탄수화물", "채소·양념"]) {
      expect(screen.getByRole("header", { name: title })).toBeOnTheScreen();
    }
    expect(
      screen.getAllByRole("button", { name: /쿠팡에서 찾기$/ }),
    ).toHaveLength(6);
    expect(
      screen.getByText("집에 있는 품목은 체크하면 살 목록에서 빠집니다."),
    ).toBeOnTheScreen();
  });

  it("2·3번: 목살 510 g, 두부 필요 1.5모 → 2모 구매, 계란 필요 18개 → 10구 2판 구매", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    expect(screen.getByText("510 g")).toBeOnTheScreen();
    expect(screen.getByText("필요 1.5모 → 2모 구매")).toBeOnTheScreen();
    expect(screen.getByText("10구 2판")).toBeOnTheScreen();
    expect(screen.getByText("필요 18개 → 10구 2판 구매")).toBeOnTheScreen();
    // 필요량과 구매량이 같으면 필요량 줄이 없다
    expect(screen.queryByText(/필요 510 g/)).toBeNull();
  });

  it("4번: 상시 재고는 수량 대신 재고 확인, 묶음 맨 뒤", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    expect(screen.getAllByText("재고 확인")).toHaveLength(2);
    expect(
      screen.getByText("살 것 4 · 재고 확인 2 · 집에 있음 0"),
    ).toBeOnTheScreen();
  });

  it("6번 (F2-08 2번): 쿠팡 버튼을 누르면 서버의 쿠팡 주소(무게가 붙은 검색어)를 앱 밖으로 연다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    await fireEvent.press(
      screen.getByRole("button", { name: "목살 쿠팡에서 찾기" }),
    );

    expect(openURL).toHaveBeenCalledWith(
      `https://www.coupang.com/np/search?q=${encodeURIComponent("돼지 목살 구이용 500g")}`,
    );
  });

  it("7번: 확정된 식단이 없는 주는 빈 화면과 식단 화면으로 가는 버튼", async () => {
    useServer("2026-12-02");
    await openShopping();

    expect(
      screen.getByText("이번 주 · 11.30(월) ~ 12.6(일)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("이 주에는 확정한 식단이 없습니다"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "식단 화면으로 가기" }),
    );
    expect(screen.getByTestId("plan-screen")).toBeOnTheScreen();
  });

  it("8번 (F2-07 2번): 식단 탭에서 보던 주가 장보기 탭의 주다. 오늘이 일요일이면 처음에는 이번 주", async () => {
    useServer("2026-12-06");
    server.shopping["2026-11-30"] = exampleShoppingList();
    server.shopping["2026-12-07"] = exampleShoppingList();
    await renderRouter(APP_DIR);
    await screen.findByText(/^이번 주 · (초안|확정됨|식단 없음)$/);

    await act(async () => router.navigate("/shopping"));
    await screen.findByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨");

    await act(async () => router.navigate("/"));
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await act(async () => router.navigate("/settings"));
    await act(async () => router.navigate("/shopping"));
    await screen.findByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨");
  });
});

describe("F2-09 1번 (v1 F-07) 집에 있음 체크와 합산 내역", () => {
  it("1·2번: 체크하면 바로 집에 있음 묶음으로 가고 저장된다. 해제하면 돌아온다. 진동 light", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    await fireEvent.press(checkOf("목살"));

    expect(
      screen.getByRole("header", { name: "집에 있음 1" }),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("at-home-1")).getByText("목살"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("shopping-item-1")).toBeNull();
    expect(
      screen.getByText("살 것 3 · 재고 확인 2 · 집에 있음 1"),
    ).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    await waitFor(() =>
      expect(server.calls).toContain(
        "PUT /api/weeks/2026-11-30/shopping-checks/1",
      ),
    );

    await fireEvent.press(checkOf("목살"));
    expect(screen.getByTestId("shopping-item-1")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: /^집에 있음/ })).toBeNull();
  });

  it("같은 품목을 빠르게 두 번 누르면 앞 요청이 끝난 뒤 마지막 값을 보낸다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(checkOf("목살"));
    await fireEvent.press(checkOf("목살"));
    const puts = () =>
      server.calls.filter((call) => call.startsWith("PUT")).length;
    expect(puts()).toBe(1);

    server.hold = null;
    await act(async () => release());
    await waitFor(() => expect(puts()).toBe(2));
    const savedMoksal = server.shopping["2026-11-30"]?.categories[0]?.items[0];
    expect(savedMoksal?.haveAtHome).toBe(false);
    expect(screen.getByTestId("shopping-item-1")).toBeOnTheScreen();
  });

  it("3번: 모든 품목을 체크하면 살 것이 없습니다", async () => {
    useServer("2026-12-02");
    const list = exampleShoppingList();
    server.shopping["2026-11-30"] = {
      categories: list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) => ({ ...item, haveAtHome: true })),
      })),
    };
    await openShopping();

    expect(screen.getByText("살 것이 없습니다")).toBeOnTheScreen();
    expect(
      screen.getByText("살 것 0 · 재고 확인 0 · 집에 있음 6"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "집에 있음 6" }),
    ).toBeOnTheScreen();
  });

  it("4번: 합산 내역을 펼치면 날짜·끼니·메뉴·분량 줄이 보이고 다시 접힌다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    const toggle = screen.getByRole("button", {
      name: "목살 510 g, 합산 내역",
    });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });

    await fireEvent.press(toggle);
    expect(
      screen.getByText("월 점심 · 제육볶음 + 밥 · 180 g"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("월 저녁 · 돼지 목살 구이 + 밥 · 330 g"),
    ).toBeOnTheScreen();

    await fireEvent.press(toggle);
    expect(screen.queryByText("월 점심 · 제육볶음 + 밥 · 180 g")).toBeNull();
    // 내역이 없는 품목은 펼칠 수 없다
    expect(
      screen.queryByRole("button", { name: /^계란 .*합산 내역/ }),
    ).toBeNull();
  });

  it("5번: 과거 주는 체크를 바꿀 수 없고 보기 전용 표시, 합산 내역은 펼친다", async () => {
    useServer("2026-12-02");
    const list = exampleShoppingList();
    server.shopping["2026-11-23"] = {
      categories: list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) =>
          item.ingredientId === 2 ? { ...item, haveAtHome: true } : item,
        ),
      })),
    };
    await renderRouter(APP_DIR);
    await screen.findByText(/^이번 주 · (초안|확정됨|식단 없음)$/);
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await act(async () => router.navigate("/shopping"));

    await screen.findByText(
      "지난주 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용",
    );
    expect(
      screen.getByText(
        "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다.",
      ),
    ).toBeOnTheScreen();
    expect(checkOf("목살").props.accessibilityState).toMatchObject({
      disabled: true,
      checked: false,
    });
    expect(checkOf("두부").props.accessibilityState).toMatchObject({
      disabled: true,
      checked: true,
    });
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 510 g, 합산 내역" }),
    );
    expect(
      screen.getByText("월 점심 · 제육볶음 + 밥 · 180 g"),
    ).toBeOnTheScreen();
  });

  it("저장이 실패하면 원래 자리로 돌아오고 그 칸 안에 실패 문구, 진동 error. 과거 주 거절은 3.6 문구", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    server.failWrites = true;

    await fireEvent.press(checkOf("목살"));

    await within(screen.getByTestId("shopping-item-1")).findByText(
      "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    );
    expect(screen.queryByTestId("at-home-1")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    server.failWrites = false;
    server.refuseWith = "past_week";
    await fireEvent.press(checkOf("목살"));
    await within(screen.getByTestId("shopping-item-1")).findByText(
      "지난 주의 목록은 보기 전용이라 바꿀 수 없습니다.",
    );
  });
});

describe("F3-57 3번 해를 넘는 주 (2026-12-28 월 ~ 2027-01-03 일)", () => {
  it("오늘 2027-01-01(금): 이번 주는 양쪽에 연도(v2 1.13), 합산 내역은 요일로, 체크는 그 주(2026-12-28)에 저장", async () => {
    useServer("2027-01-01");
    server.shopping["2026-12-28"] = exampleShoppingList();
    // openShopping이 기다리는 머리말 모양(` · 11.30(월) ~ `)에는 연도가 없어 여기서는 머리말 전체를 기다린다
    await renderRouter(APP_DIR, { initialUrl: "/shopping" });

    expect(
      await screen.findByText(
        "이번 주 · 2026.12.28(월) ~ 2027.1.3(일) · 확정됨",
      ),
    ).toBeOnTheScreen();
    expect(server.calls).toContain("GET /api/weeks/2026-12-28/shopping-list");

    await fireEvent.press(
      screen.getByRole("button", { name: "목살 510 g, 합산 내역" }),
    );
    expect(
      screen.getByText("월 점심 · 제육볶음 + 밥 · 180 g"),
    ).toBeOnTheScreen();

    await fireEvent.press(checkOf("목살"));
    await waitFor(() =>
      expect(server.calls).toContain(
        "PUT /api/weeks/2026-12-28/shopping-checks/1",
      ),
    );
  });

  it("오늘 2027-01-04(월): 지난주(2026-12-28 주)는 보기 전용이고 양쪽에 연도", async () => {
    useServer("2027-01-04");
    server.shopping["2026-12-28"] = exampleShoppingList();
    await renderRouter(APP_DIR);
    await screen.findByText(/^이번 주 · (초안|확정됨|식단 없음)$/);
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await act(async () => router.navigate("/shopping"));

    await screen.findByText(
      "지난주 · 2026.12.28(월) ~ 2027.1.3(일) · 확정됨 · 보기 전용",
    );
    expect(checkOf("목살").props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });
});

describe("F2-08 1번 (v1 F-13) 쿠팡 열어봄", () => {
  it("1·2·4번: 처음에는 없고, 누르면 그 품목만 열어봄. 살 목록과 체크는 그대로", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    expect(screen.queryByRole("button", { name: /열어봄/ })).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "목살 쿠팡에서 찾기" }),
    );

    expect(
      screen.getByRole("button", { name: "목살 열어봄, 쿠팡에서 다시 찾기" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("열어봄 · 쿠팡에서 다시 찾기")).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: /열어봄/ })).toHaveLength(1);
    expect(checkOf("목살").props.accessibilityState).toMatchObject({
      checked: false,
    });
  });

  it("3번: 앱을 다시 열어도 같은 날이면 남는다. 6번: 다른 주에는 없다. 7번: 날짜가 바뀌면 지워진다", async () => {
    useServer("2026-12-06");
    server.shopping["2026-11-30"] = exampleShoppingList();
    server.shopping["2026-12-07"] = exampleShoppingList();
    await openShopping();
    await fireEvent.press(
      screen.getByRole("button", { name: "목살 쿠팡에서 찾기" }),
    );

    // 3번: 다시 연다 (같은 날)
    await openShopping();
    expect(
      screen.getByRole("button", { name: "목살 열어봄, 쿠팡에서 다시 찾기" }),
    ).toBeOnTheScreen();

    // 6번: 다음 주의 목살에는 없다
    await act(async () => router.navigate("/"));
    await screen.findByText(/^이번 주 · (초안|확정됨|식단 없음)$/);
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await act(async () => router.navigate("/shopping"));
    await screen.findByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨");
    expect(
      screen.getByRole("button", { name: "목살 쿠팡에서 찾기" }),
    ).toBeOnTheScreen();

    // 7번: 날짜가 바뀐 뒤 다시 열면 이번 주(12.7)에도 기억이 없다
    server.today = "2026-12-07";
    await openShopping();
    await screen.findByText("이번 주 · 12.7(월) ~ 12.13(일) · 확정됨");
    expect(screen.queryByRole("button", { name: /열어봄/ })).toBeNull();
  });
});

describe("F2-08 공통: 로딩·오류 (design-v2 3.7)", () => {
  it("읽기에 실패하면 오류 화면이고 다시 시도로 불러온다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    server.failShopping = true;
    await renderRouter(APP_DIR, { initialUrl: "/shopping" });

    await screen.findByText("화면을 불러오지 못했습니다");
    server.failShopping = false;
    await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));
    await screen.findByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨");
  });
});

describe("F2-08 4번 (구현 뒤 추가된 조건) 품목이 많은 주, 긴 이름, 상시 재고만 남은 주", () => {
  it("품목 26개: 모두 그려지고 맨 아래 품목까지 있다. 가장 긴 재료 이름은 자르지 않는다", async () => {
    useServer("2026-12-02");
    const list = exampleShoppingList();
    const [protein] = list.categories;
    const template = protein?.items[1];
    if (protein === undefined || template === undefined) throw new Error();
    const longName =
      "국내산 무항생제 돼지 앞다리살 수육용 덩어리 (껍데기 포함)";
    const many = Array.from({ length: 22 }, (_, index) => ({
      ...template,
      ingredientId: 100 + index,
      name: index === 21 ? longName : `재료 ${index + 1}`,
    }));
    protein.items = [...protein.items, ...many];
    server.shopping["2026-11-30"] = list;
    await openShopping();

    const total = list.categories.reduce(
      (sum, category) => sum + category.items.length,
      0,
    );
    expect(total).toBeGreaterThanOrEqual(25);
    for (const category of list.categories) {
      for (const item of category.items) {
        expect(
          screen.getByRole("checkbox", { name: `${item.name} 집에 있음` }),
        ).toBeOnTheScreen();
      }
    }
    const longText = screen.getByText(longName);
    expect(longText.props.numberOfLines).toBeUndefined();
  });

  it("모든 끼니가 외식·스킵인 확정 주: 상시 재고 6개만 재고 확인으로 보인다", async () => {
    useServer("2026-12-02");
    const list = exampleShoppingList();
    const staple = list.categories
      .flatMap((category) => category.items)
      .find((item) => item.kind === "stock_check");
    if (staple === undefined) throw new Error();
    const names = [
      "단백질 파우더",
      "김치",
      "다진마늘",
      "고추장",
      "올리브유",
      "소금·후추",
    ];
    server.shopping["2026-11-30"] = {
      ...list,
      categories: [
        {
          category: "veg_seasoning",
          items: names.map((name, index) => ({
            ...staple,
            ingredientId: 200 + index,
            name,
            category: "veg_seasoning" as const,
          })),
        },
      ],
    };
    await openShopping();

    expect(screen.getAllByText("재고 확인")).toHaveLength(6);
    for (const name of names) {
      expect(screen.getByText(name)).toBeOnTheScreen();
    }
  });
});

describe("F2-09 3번 (구현 뒤 추가된 조건) 빠르게 여러 번 누름", () => {
  it("같은 체크를 세 번 빠르게 누르면 마지막 누름(체크)이 화면과 서버에 같게 남는다", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(checkOf("목살"));
    await fireEvent.press(checkOf("목살"));
    await fireEvent.press(checkOf("목살"));

    server.hold = null;
    await act(async () => release());
    await waitFor(() =>
      expect(
        server.shopping["2026-11-30"]?.categories[0]?.items[0]?.haveAtHome,
      ).toBe(true),
    );
    await waitFor(() =>
      expect(screen.getByTestId("at-home-1")).toBeOnTheScreen(),
    );
    expect(
      server.calls.filter((call) => call.startsWith("PUT")).length,
    ).toBeLessThanOrEqual(2);
  });
});

describe("F2-44 저장한 쿠팡 상품 열기 (design-v2 22.3)", () => {
  const PRODUCT_URL =
    "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";
  const POWDER_URL = "https://www.coupang.com/vp/products/111";

  /** 목살(일반 품목)과 단백질 파우더(재고 확인)에 PC 확장에서 상품을 저장해 둔 목록 (api-v2 5.5 예) */
  function withSavedProducts() {
    const list = exampleShoppingList();
    const [protein] = list.categories;
    if (protein === undefined) throw new Error("fixture");
    protein.items = protein.items.map((item) =>
      item.ingredientId === 1
        ? {
            ...item,
            coupangProduct: {
              url: PRODUCT_URL,
              unitAmount: 500,
              fillQuantity: 1,
            },
          }
        : item.ingredientId === 4
          ? {
              ...item,
              coupangProduct: {
                url: POWDER_URL,
                unitAmount: null,
                fillQuantity: null,
              },
            }
          : item,
    );
    return list;
  }

  it("1번: 저장한 품목은 저장한 상품을 열고 담을 수를 글자로 알린다. 저장하지 않은 품목은 지금처럼 검색", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = withSavedProducts();
    await openShopping();

    const row = within(screen.getByTestId("shopping-item-1"));
    const button = row.getByRole("button", {
      name: "목살 쿠팡에서 저장한 상품 열기",
    });
    expect(button.props.accessibilityHint).toBe(
      "쿠팡 앱이나 Safari에서 열립니다. 1개 담으면 됩니다",
    );
    expect(
      row.getByText("저장한 상품 1개 500 g · 1개 담으면 됩니다"),
    ).toBeOnTheScreen();
    expect(
      row.getByRole("button", { name: "목살 검색으로 찾기" }),
    ).toBeOnTheScreen();
    // 재고 확인 품목은 수량을 직접. 힌트도 같은 뜻 (v2 3.10)
    const powder = within(screen.getByTestId("shopping-item-4"));
    expect(powder.getByText("저장한 상품 · 수량은 직접")).toBeOnTheScreen();
    expect(
      powder.getByRole("button", { name: /저장한 상품 열기$/ }).props
        .accessibilityHint,
    ).toBe("쿠팡 앱이나 Safari에서 열립니다. 수량은 직접 정합니다");
    // 저장하지 않은 품목은 그대로 (검색으로 찾기 버튼도 없다)
    const tofu = within(screen.getByTestId("shopping-item-2"));
    expect(
      tofu.getByRole("button", { name: "두부 쿠팡에서 찾기" }),
    ).toBeOnTheScreen();
    expect(tofu.queryByText("검색으로 찾기")).toBeNull();

    await fireEvent.press(button);
    expect(openURL).toHaveBeenCalledWith(PRODUCT_URL);

    await fireEvent.press(
      screen.getByRole("button", { name: "두부 쿠팡에서 찾기" }),
    );
    expect(openURL).toHaveBeenLastCalledWith(
      `https://www.coupang.com/np/search?q=${encodeURIComponent("두부")}`,
    );
  });

  it("3번: 저장한 상품을 열면 열어봄 · 저장한 상품 다시 열기. 검색으로 찾기도 그 품목을 열어봄으로", async () => {
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = withSavedProducts();
    await openShopping();

    await fireEvent.press(
      screen.getByRole("button", { name: "목살 쿠팡에서 저장한 상품 열기" }),
    );
    expect(
      screen.getByRole("button", {
        name: "목살 열어봄, 저장한 상품 다시 열기",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("열어봄 · 저장한 상품 다시 열기"),
    ).toBeOnTheScreen();

    // 검색으로 찾기: 검색 주소를 열고 그 품목이 열어봄
    await fireEvent.press(
      screen.getByRole("button", { name: "단백질 파우더 검색으로 찾기" }),
    );
    expect(openURL).toHaveBeenLastCalledWith(
      `https://www.coupang.com/np/search?q=${encodeURIComponent("단백질 파우더")}`,
    );
    expect(
      screen.getByRole("button", {
        name: "단백질 파우더 열어봄, 저장한 상품 다시 열기",
      }),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: /열어봄/ })).toHaveLength(2);
  });
});

describe("qa BUG2-10 가장 큰 글자에서 품목의 체크는 첫 줄 자리 (design-v2 3.3·3.5)", () => {
  afterEach(() => {
    windowSize.fontScale = 1;
  });

  it("배율 3.1: 체크 자리는 첫 줄 높이(17pt 줄 22 × 3.1)이고 칸 위에 붙는다", async () => {
    windowSize.fontScale = 3.1;
    useServer("2026-12-02");
    server.shopping["2026-11-30"] = exampleShoppingList();
    await openShopping();

    const check = checkOf("목살");
    const slot = check.parent?.parent;
    const flat = (style: unknown) =>
      Object.assign({}, ...[style].flat(Number.POSITIVE_INFINITY));
    // 체크를 감싼 자리의 높이가 첫 줄 높이다 (두 줄 가운데로 내려가지 않는다)
    const heights = [check.parent, slot]
      .map((node) => flat(node?.props.style).height)
      .filter((height) => height !== undefined);
    expect(heights).toContain(22 * 3.1);
  });
});
