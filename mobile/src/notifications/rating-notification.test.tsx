/**
 * 평가 요청 알림을 누르거나 버튼(또 먹을래·별로)을 눌렀을 때 (F2-19 3·9번, docs/design-v2.md 11.2 나 방식, 11.3).
 * 알림이 실제로 오는지·버튼이 보이는지는 실기기에서 본다. expo-notifications 대역은 testing/native-module-mocks.ts.
 */
import {
  act,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { recipeIdOf } from "../plan/testing/plan-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { forgetAppliedNotifications } from "./apply-scheduled-notifications";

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

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: true,
    widgets: false,
  },
}));
jest.mock("../plan/plan-header-toolbar", () => ({
  PlanHeaderToolbar: () => null,
}));

const mockNotifications = jest.requireMock<{
  __state: { permission: string };
  __tap: (response: unknown) => void;
}>("expo-notifications");

const APP_DIR = "./src/app";
let server: FakeServer;

async function openApp(today: string) {
  server = createFakeServer(today);
  server.weeks["2026-11-30"] = { status: "confirmed" };
  installFakeServer(server);
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

/** 평가 요청 알림의 응답. action이 null이면 본문을 누름 */
function ratingResponse(
  meal: { date: string; slot: "lunch" | "dinner"; recipeName: string },
  action: "again" | "meh" | null,
) {
  return {
    actionIdentifier: action ?? "expo.modules.notifications.actions.DEFAULT",
    notification: {
      request: {
        identifier: `rating-${meal.date}-${meal.slot}`,
        content: {
          data: {
            planDay: { kind: "day", weekStart: "2026-11-30", day: meal.date },
            ratedMeal: {
              date: meal.date,
              slot: meal.slot,
              recipeId: recipeIdOf(meal.recipeName),
            },
          },
        },
      },
    },
  };
}

function mealCell(slot: "lunch" | "dinner") {
  return screen.getByTestId(`meal-${slot}`);
}

beforeEach(() => {
  storedFiles.clear();
  forgetAppliedNotifications();
  jest.clearAllMocks();
  mockNotifications.__state.permission = "granted";
});

describe("F2-19 평가 요청 알림에서 평가하기 (11.2 나 방식: 버튼을 누르면 앱이 열리며 저장)", () => {
  it("3번: 화요일 저녁 알림의 '별로'를 누르면 식단 탭의 화요일이 열리고 그 칸에 별로가 저장돼 보인다", async () => {
    await openApp("2026-12-02");

    await act(async () => {
      mockNotifications.__tap(
        ratingResponse(
          {
            date: "2026-12-01",
            slot: "dinner",
            recipeName: "돼지 목살 구이 + 밥",
          },
          "meh",
        ),
      );
    });

    await within(mealCell("dinner")).findByText("별로");
    expect(
      screen.getByRole("button", { name: /^화 1[ ,]/ }).props
        .accessibilityState,
    ).toMatchObject({ selected: true });
    expect(server.calls).toContain("PUT /api/meals/2026-12-01/dinner/rating");
  });

  it("알림 본문을 누르면 그 날이 열리기만 하고 저장하지 않는다 (평가는 그 칸의 …에서)", async () => {
    await openApp("2026-12-02");

    await act(async () => {
      mockNotifications.__tap(
        ratingResponse(
          { date: "2026-12-01", slot: "lunch", recipeName: "소고기 안심 + 밥" },
          null,
        ),
      );
    });

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^화 1[ ,]/ }).props
          .accessibilityState,
      ).toMatchObject({ selected: true }),
    );
    expect(server.calls.some((call) => call.includes("/rating"))).toBe(false);
  });

  it("알림 뒤에 그 칸의 메뉴가 바뀌었으면 저장하지 않고 그 칸 안에 안내가 보인다", async () => {
    await openApp("2026-12-02");
    // 알림은 "돼지 목살 구이 + 밥"으로 예약됐는데 지금은 다른 메뉴
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        1: { dinner: { name: "연어 구이 + 밥", kcal: 700, proteinG: 50 } },
      },
    };

    await act(async () => {
      mockNotifications.__tap(
        ratingResponse(
          {
            date: "2026-12-01",
            slot: "dinner",
            recipeName: "돼지 목살 구이 + 밥",
          },
          "again",
        ),
      );
    });

    await within(mealCell("dinner")).findByText(
      "이 끼니의 메뉴가 알림 뒤에 바뀌어 평가하지 않았습니다. 지금 메뉴로 다시 골라 주세요.",
    );
    expect(server.calls.some((call) => call.includes("/rating"))).toBe(false);
  });

  it("9번: 일요일 저녁 알림을 월요일에 '별로'로 고르면 지난 주라 저장되지 않고 그 칸 안에 문구가 보인다 (오류 화면이 아니다)", async () => {
    await openApp("2026-12-07");
    server.refuseWith = "past_week";

    await act(async () => {
      mockNotifications.__tap(
        ratingResponse(
          {
            date: "2026-12-06",
            slot: "dinner",
            recipeName: "돼지 목살 구이 + 밥",
          },
          "meh",
        ),
      );
    });

    await screen.findByText("지난주 · 확정됨 · 보기 전용");
    await within(mealCell("dinner")).findByText(
      "지난 주는 보기 전용이라 바꿀 수 없습니다.",
    );
  });
});
