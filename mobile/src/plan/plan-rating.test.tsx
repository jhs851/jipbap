import * as Haptics from "expo-haptics";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { AppState, type AppStateStatus } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";

/**
 * F2-18 앱 평가: 식단 화면에서 (docs/design-v2.md 12장, docs/api-v2.md 4.7).
 * "…" 메뉴는 네이티브 메뉴가 없는 빌드의 대신 그리기(동작 시트)로 보인다. 시스템 메뉴의 구획 제목·켜짐 표시는 meal-menu.test.tsx.
 */

// 기기에 기억하는 파일 (expo-file-system). 이 테스트는 기억을 보지 않으므로 비어 있게 둔다.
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

// "…" 메뉴의 대신 그리기(동작 시트). 테스트가 고를 항목을 정한다.
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

// 진동 (expo-haptics). 어느 진동을 냈는지 본다 (design-v2 1.10).
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

// 내비게이션 막대 단추는 시스템이 그려 테스트 화면에 나오지 않는다. 이 테스트는 막대를 쓰지 않는다.
jest.mock("./plan-header-toolbar", () => ({ PlanHeaderToolbar: () => null }));

// 앱 상태 (다시 나타남). 앱이 부른 addEventListener의 듣는 함수를 모아 직접 부른다.
const appStateListeners = new Set<(state: AppStateStatus) => void>();
jest
  .spyOn(AppState, "addEventListener")
  .mockImplementation((_type, handler) => {
    appStateListeners.add(handler);
    return { remove: () => appStateListeners.delete(handler) };
  });

async function reappear() {
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("background");
  });
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("active");
  });
}

const APP_DIR = "./src/app";
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
let server: FakeServer;

/** 오늘 2026-12-02(수). 이번 주(11.30) 확정, 화요일 저녁 연어 구이, 월요일 점심 외식, 수요일 저녁 치팅 */
function useWeek() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
  server.weeks["2026-11-30"] = {
    status: "confirmed",
    days: {
      0: { lunch: "eat_out" },
      1: { dinner: { name: "연어 구이 + 밥", kcal: 705, proteinG: 50 } },
      2: { dinner: "cheat" },
    },
  };
}

async function openApp() {
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

function dayCell(prefix: string) {
  return screen.getByRole("button", { name: new RegExp(`^${prefix}[ ,]`) });
}

function mealCell(slot: "lunch" | "snack" | "dinner") {
  return screen.getByTestId(`meal-${slot}`);
}

/** "…"를 눌러 메뉴 항목 글자를 받는다 (아무것도 고르지 않고 닫는다) */
async function menuLabels(slotLabel: string): Promise<readonly string[]> {
  let labels: readonly string[] = [];
  showOptionsSheetMock.mockImplementationOnce((shown) => {
    labels = shown;
  });
  await fireEvent.press(
    screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
  );
  return labels;
}

/** "…"를 눌러 글자가 label인 항목을 고른다 */
async function pickFromMenu(slotLabel: string, label: string) {
  showOptionsSheetMock.mockImplementationOnce((shown, onPick) => {
    const index = shown.indexOf(label);
    if (index < 0) throw new Error(`메뉴에 ${label}이 없다: ${shown}`);
    onPick(index);
  });
  await fireEvent.press(
    screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
  );
}

const ratingWrites = () =>
  server.calls.filter((call) => call.includes("/rating"));

beforeEach(() => {
  jest.clearAllMocks();
  appStateListeners.clear();
});

describe("F2-18 1번: 지난 날 저녁에 별로를 누르면 평가 표시가 보이고, 앱이 다시 나타나도 남는다", () => {
  it("화요일 저녁 메뉴의 먹은 뒤 평가 구획에서 별로 → 셋째 줄 끝에 별로, VoiceOver 이름 끝에 평가, 진동 light", async () => {
    useWeek();
    await openApp();
    await fireEvent.press(dayCell("화 1"));

    // 평가가 없는 칸: 위 구획(2.6) 아래에 또 먹을래·별로 (지우기는 없다)
    expect(await menuLabels("저녁")).toEqual([
      "교체",
      "외식으로 표시",
      "스킵으로 표시",
      "레시피 보기",
      "또 먹을래",
      "별로",
    ]);
    // 평가가 없으면 셋째 줄에 아무것도 붙지 않는다 (12.5)
    expect(within(mealCell("dinner")).queryByText("별로")).toBeNull();

    await pickFromMenu("저녁", "별로");

    expect(ratingWrites()).toEqual(["PUT /api/meals/2026-12-01/dinner/rating"]);
    await within(mealCell("dinner")).findByText("별로");
    expect(
      within(mealCell("dinner")).getByLabelText(
        "저녁, 연어 구이 + 밥, 705 kcal, 단백질 50 g, 평가 별로",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    // 완료 알림 줄은 없다 (표시 자체가 결과, 12.4)
    expect(within(mealCell("dinner")).queryByText(/평가/)).toBeNull();

    // 앱이 다시 나타나면 서버에서 다시 읽고, 평가는 그대로 보인다
    const readsBefore = server.calls.filter((call) =>
      call.startsWith("GET /api/weeks/2026-11-30/plan"),
    ).length;
    await reappear();
    await waitFor(() =>
      expect(
        server.calls.filter((call) =>
          call.startsWith("GET /api/weeks/2026-11-30/plan"),
        ).length,
      ).toBeGreaterThan(readsBefore),
    );
    expect(within(mealCell("dinner")).getByText("별로")).toBeOnTheScreen();
  });

  it("오늘(수) 점심도 평가할 수 있다. 저장하는 동안 그 칸의 … 자리는 처리 중(평가 저장 중)이고 다른 칸의 …는 누를 수 없다", async () => {
    useWeek();
    let release = () => {};
    await openApp();
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await pickFromMenu("점심", "또 먹을래");

    expect(await screen.findByLabelText("평가 저장 중")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "점심 바꾸기" })).toBeNull();
    expect(screen.getByRole("button", { name: "간식 바꾸기" })).toBeDisabled();

    await act(async () => {
      server.hold = null;
      release();
    });
    await within(mealCell("lunch")).findByText("또 먹을래");
    expect(ratingWrites()).toEqual(["PUT /api/meals/2026-12-02/lunch/rating"]);
  });
});

describe("F2-18 2번: 또 먹을래로 바꾸고, 평가 지우기로 없앤다", () => {
  it("별로인 칸에서 또 먹을래 → 표시가 바뀐다. 평가 지우기 → 표시가 없어진다. 고른 값을 다시 고르면 요청하지 않는다", async () => {
    useWeek();
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        1: {
          dinner: {
            name: "연어 구이 + 밥",
            kcal: 705,
            proteinG: 50,
            rating: "meh",
          },
        },
      },
    };
    await openApp();
    await fireEvent.press(dayCell("화 1"));
    expect(within(mealCell("dinner")).getByText("별로")).toBeOnTheScreen();

    // 평가가 있으면 지우기가 붙는다 (12.2 표)
    expect(await menuLabels("저녁")).toEqual([
      "교체",
      "외식으로 표시",
      "스킵으로 표시",
      "레시피 보기",
      "또 먹을래",
      "별로",
      "평가 지우기",
    ]);

    // 이미 고른 값을 다시 고르면 아무것도 하지 않는다
    await pickFromMenu("저녁", "별로");
    expect(ratingWrites()).toEqual([]);

    await pickFromMenu("저녁", "또 먹을래");
    await within(mealCell("dinner")).findByText("또 먹을래");
    expect(within(mealCell("dinner")).queryByText("별로")).toBeNull();
    expect(ratingWrites()).toEqual(["PUT /api/meals/2026-12-01/dinner/rating"]);

    await pickFromMenu("저녁", "평가 지우기");
    await waitFor(() =>
      expect(within(mealCell("dinner")).queryByText("또 먹을래")).toBeNull(),
    );
    expect(ratingWrites()).toEqual([
      "PUT /api/meals/2026-12-01/dinner/rating",
      "DELETE /api/meals/2026-12-01/dinner/rating",
    ]);
    expect(
      within(mealCell("dinner")).getByLabelText(
        "저녁, 연어 구이 + 밥, 705 kcal, 단백질 50 g",
      ),
    ).toBeOnTheScreen();
    expect(await menuLabels("저녁")).toEqual([
      "교체",
      "외식으로 표시",
      "스킵으로 표시",
      "레시피 보기",
      "또 먹을래",
      "별로",
    ]);
  });

  it("교체로 메뉴가 바뀌면 평가 표시가 사라진다 (평가는 그때 있던 레시피에 붙는다, 12.2)", async () => {
    useWeek();
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        1: {
          dinner: {
            name: "연어 구이 + 밥",
            kcal: 705,
            proteinG: 50,
            rating: "again",
          },
        },
      },
    };
    server.releaseWith = null;
    await openApp();
    await fireEvent.press(dayCell("화 1"));
    expect(within(mealCell("dinner")).getByText("또 먹을래")).toBeOnTheScreen();

    await pickFromMenu("저녁", "외식으로 표시");

    await within(mealCell("dinner")).findByText("외식");
    expect(within(mealCell("dinner")).queryByText("또 먹을래")).toBeNull();
  });
});

describe("F2-18 3번: 평가할 수 없는 칸에는 평가 버튼이 없다", () => {
  it("목요일(미래) 점심·저녁, 간식, 외식 칸의 메뉴에 평가 항목이 없고, 치팅 칸은 … 자체가 없다", async () => {
    useWeek();
    await openApp();

    // 오늘(수): 간식은 평가하지 않는다 (Q37), 저녁은 치팅이라 …가 없다
    expect(await menuLabels("간식")).toEqual([
      "교체",
      "외식으로 표시",
      "스킵으로 표시",
      "레시피 보기",
    ]);
    expect(screen.queryByRole("button", { name: "저녁 바꾸기" })).toBeNull();

    await fireEvent.press(dayCell("목 3"));
    for (const slot of ["점심", "저녁"]) {
      expect(await menuLabels(slot)).toEqual([
        "교체",
        "외식으로 표시",
        "스킵으로 표시",
        "레시피 보기",
      ]);
    }

    await fireEvent.press(dayCell("월 30"));
    expect(await menuLabels("점심")).toEqual(["외식 해제"]);
  });

  it("과거 주: … 단추가 없고, 남아 있는 평가는 보기 전용으로 보인다 (12.3)", async () => {
    useWeek();
    server.weeks["2026-11-23"] = {
      status: "confirmed",
      days: {
        0: {
          lunch: {
            name: "소고기 안심 + 밥",
            kcal: 650,
            proteinG: 53,
            rating: "again",
          },
        },
      },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText(/지난주 · 확정됨/);
    await fireEvent.press(dayCell("월 23"));

    expect(screen.queryByRole("button", { name: /바꾸기$/ })).toBeNull();
    expect(within(mealCell("lunch")).getByText("또 먹을래")).toBeOnTheScreen();
    expect(
      within(mealCell("lunch")).getByLabelText(
        "점심, 소고기 안심 + 밥, 650 kcal, 단백질 53 g, 평가 또 먹을래",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-57 3번 해를 넘는 주 (2026-12-28 월 ~ 2027-01-03 일)", () => {
  it("오늘 2027-01-01(금): 어제(2026-12-31 목) 저녁도 오늘 점심도 평가하고 그 날짜로 저장한다. 내일(토)은 평가 항목이 없다", async () => {
    server = createFakeServer("2027-01-01");
    installFakeServer(server);
    server.weeks["2026-12-28"] = { status: "confirmed" };
    await openApp();
    expect(screen.getByText("2026.12.28(월) ~ 2027.1.3(일)")).toBeOnTheScreen();

    // 오늘(금 1) 점심
    await pickFromMenu("점심", "또 먹을래");
    await within(mealCell("lunch")).findByText("또 먹을래");
    expect(ratingWrites()).toEqual(["PUT /api/meals/2027-01-01/lunch/rating"]);

    // 어제(목 31) 저녁: 해가 바뀌기 전 날
    await fireEvent.press(dayCell("목 31"));
    await pickFromMenu("저녁", "별로");
    await within(mealCell("dinner")).findByText("별로");
    expect(ratingWrites()).toEqual([
      "PUT /api/meals/2027-01-01/lunch/rating",
      "PUT /api/meals/2026-12-31/dinner/rating",
    ]);

    // 내일(토 2)은 아직 먹지 않아 평가 항목이 없다
    await fireEvent.press(dayCell("토 2"));
    const labels = await menuLabels("저녁");
    expect(labels).not.toContain("또 먹을래");
    expect(labels).not.toContain("별로");
  });
});

describe("F2-18 저장 실패와 거절 (12.4)", () => {
  it("예상 못 한 오류: 그 칸 안에 저장 실패 문구, 평가 표시는 하기 전 그대로, 진동 error", async () => {
    useWeek();
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        1: {
          dinner: {
            name: "연어 구이 + 밥",
            kcal: 705,
            proteinG: 50,
            rating: "meh",
          },
        },
      },
    };
    await openApp();
    await fireEvent.press(dayCell("화 1"));
    server.failWrites = true;

    await pickFromMenu("저녁", "또 먹을래");

    await within(mealCell("dinner")).findByText(SAVE_FAILED);
    expect(within(mealCell("dinner")).getByText("별로")).toBeOnTheScreen();
    expect(within(mealCell("dinner")).queryByText("또 먹을래")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it.each([
    ["future_meal", "아직 지나지 않은 끼니는 평가할 수 없습니다."],
    ["past_week", "지난 주는 보기 전용이라 바꿀 수 없습니다."],
    [
      "not_recipe_cell",
      "지금은 할 수 없는 동작입니다. 화면을 아래로 당겨 새로 고친 뒤 다시 시도해 주세요.",
    ],
  ])("거절 %s: 그 칸 안에 12.4 문구, 진동 error", async (reason, text) => {
    useWeek();
    await openApp();
    server.refuseWith = reason;

    await pickFromMenu("점심", "별로");

    await within(mealCell("lunch")).findByText(text);
    expect(within(mealCell("lunch")).queryByText("별로")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});
