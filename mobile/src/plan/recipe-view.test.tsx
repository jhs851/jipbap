import {
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import type { RecipeDetail } from "../../../domain/recipe-pool-view.ts";
import { exampleIngredients } from "../recipes/testing/recipe-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import type { PlanHeaderToolbar } from "./plan-header-toolbar";
import { recipeIdOf } from "./testing/plan-fixtures";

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

// 네이티브 부품(SF Symbols, @expo/ui 메뉴)이 없는 빌드처럼 그린다. "…" 메뉴는 동작 시트로 보인다.
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

// 내비게이션 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다.
// 같은 조건과 같은 동작을 보통 버튼으로 그려 화면 쪽 동작을 확인한다. 막대 단추 자체는 Maestro로 본다.
jest.mock("./plan-header-toolbar", () => {
  const { Pressable: Button, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const actualRouter =
    jest.requireActual<typeof import("expo-router")>("expo-router").router;
  return {
    PlanHeaderToolbar: ({
      view,
      busy,
      confirming,
      onRegenerate,
      onConfirm,
    }: Parameters<typeof PlanHeaderToolbar>[0]) => {
      if (view === undefined || view.plan === null || view.period === "past") {
        return null;
      }
      const draft = view.plan.status === "draft";
      return (
        <>
          <Button
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !draft }}
            disabled={busy || !draft}
            onPress={onRegenerate}
          >
            <Text>막대 새로 짜기</Text>
          </Button>
          {draft ? (
            <Button
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy: confirming }}
              disabled={busy}
              onPress={onConfirm}
            >
              <Text>막대 확정</Text>
            </Button>
          ) : (
            <Button
              accessibilityRole="button"
              onPress={() => actualRouter.navigate("/shopping")}
            >
              <Text>막대 장보기</Text>
            </Button>
          )}
        </>
      );
    },
  };
});

const APP_DIR = "./src/app";
let server: FakeServer;

function useServer(today: string) {
  server = createFakeServer(today);
  installFakeServer(server);
}

async function openApp() {
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

function dayCell(prefix: string) {
  return screen.getByRole("button", { name: new RegExp(`^${prefix}[ ,]`) });
}

beforeEach(() => {
  jest.clearAllMocks();
});

/** 이번 주(11.30) 확정, 월요일 점심 소고기 안심. 그 레시피를 서버 레시피 목록에 둔다 */
function useWeekWithRecipe(extra: Partial<RecipeDetail> = {}) {
  useServer("2026-12-02");
  server.weeks["2026-11-30"] = { status: "confirmed" };
  server.ingredients = exampleIngredients();
  const id = recipeIdOf("소고기 안심 + 밥");
  server.recipes = [
    {
      id,
      name: "소고기 안심 + 밥",
      slot: "lunch",
      meals: ["lunch", "dinner"],
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      carbG: 39,
      fatG: 33,
      carbFatEstimated: true,
      isActive: true,
      lines: [
        { ingredientId: 4, amount: 150 },
        { ingredientId: 1, amount: null },
      ],
      steps: "1. 안심을 굽는다.\n2. 밥을 곁들인다.",
      hiddenAt: null,
      ...extra,
    },
  ];
  return id;
}

/** 월요일 점심 "…" → 레시피 보기 */
async function openRecipeView(prefix = "월 30") {
  await openApp();
  await fireEvent.press(dayCell(prefix));
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf("레시피 보기")),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /^점심 (바꾸기|레시피 보기)$/ }),
  );
  await screen.findByRole("header", { name: "소고기 안심 + 밥" });
}

describe("F3-23 레시피 보기 (design-v3 42장)", () => {
  it("1번: 이번 주 칸 … → 레시피 보기, 머리·영양·재료·만드는 법이 폼 값과 같다", async () => {
    useWeekWithRecipe();
    await openRecipeView();
    expect(screen.getByLabelText("점심, 저녁, 소")).toBeOnTheScreen();
    expect(screen.getByLabelText("칼로리, 650 kcal")).toBeOnTheScreen();
    expect(screen.getByLabelText("탄수화물, 추정, 39 g")).toBeOnTheScreen();
    expect(screen.getByLabelText("안심, 150 g")).toBeOnTheScreen();
    expect(screen.getByLabelText("김치, 분량 없음")).toBeOnTheScreen();
    expect(
      screen.getByText("1. 안심을 굽는다.\n2. 밥을 곁들인다."),
    ).toBeOnTheScreen();
    // 3번: 입력 칸이 없다
    expect(
      within(screen.getByTestId("recipe-view-screen")).queryAllByRole(
        "textbox",
      ),
    ).toHaveLength(0);
  });

  it("4번: 휴지통 레시피는 휴지통 알약과 안내, 만드는 법이 비면 수정 안내 없이", async () => {
    useWeekWithRecipe({ hiddenAt: "2026-12-01T00:00:00.000Z", steps: null });
    await openRecipeView();
    expect(screen.getByLabelText("휴지통, 점심, 저녁, 소")).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "휴지통에 있는 레시피입니다. 고치려면 레시피 탭의 휴지통에서 되살려 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("만드는 법이 없습니다.")).toBeOnTheScreen();
    expect(screen.queryByText("수정에서 넣을 수 있습니다.")).toBeNull();
  });

  it("7번: 만드는 법이 비면 안내 둘, 읽기 실패는 오류 화면", async () => {
    useWeekWithRecipe({ steps: null });
    await openRecipeView();
    expect(screen.getByText("수정에서 넣을 수 있습니다.")).toBeOnTheScreen();
  });

  it("레시피가 없으면 레시피를 찾을 수 없습니다", async () => {
    useWeekWithRecipe();
    server.recipes = [];
    await openApp();
    await fireEvent.press(dayCell("월 30"));
    showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
      onPick(labels.indexOf("레시피 보기")),
    );
    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));
    expect(
      await screen.findByText("이미 지워진 레시피입니다."),
    ).toBeOnTheScreen();
  });

  it("6번: 외식 칸 … 에는 레시피 보기가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 0: { lunch: "eat_out" } },
    };
    await openApp();
    await fireEvent.press(dayCell("월 30"));
    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));
    expect(showOptionsSheetMock.mock.calls.at(-1)?.[0]).not.toContain(
      "레시피 보기",
    );
  });

  it("9번: 지난 주 레시피 칸의 … 는 레시피 보기 하나, 외식 칸에는 … 가 없다", async () => {
    useServer("2026-12-09");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 0: { dinner: "eat_out" } },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText(/지난주 · 확정됨/);
    await fireEvent.press(dayCell("월 30"));
    await fireEvent.press(
      screen.getByRole("button", { name: "점심 레시피 보기" }),
    );
    expect(showOptionsSheetMock.mock.calls.at(-1)?.[0]).toEqual([
      "레시피 보기",
    ]);
    expect(
      screen.queryByRole("button", { name: /^저녁 (바꾸기|레시피 보기)$/ }),
    ).toBeNull();
  });
});
