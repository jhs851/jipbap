import * as Haptics from "expo-haptics";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { AccessibilityInfo, AppState } from "react-native";
import type { RememberedMeal } from "../../../domain/remembered-meal.ts";
import { requestPlanDay } from "../navigation/plan-day-request";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import type { PlanHeaderToolbar } from "./plan-header-toolbar";
import {
  createRememberedFake,
  installRememberedFake,
  type RememberedFake,
} from "./testing/remembered-fake";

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
jest.mock("./plan-header-toolbar", () => ({
  PlanHeaderToolbar: (_props: Parameters<typeof PlanHeaderToolbar>[0]) => null,
}));

const NEXT_WEEK = "2026-12-07";
const FOOTER =
  "다음 주 식단을 처음 만들 때(일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니들을 외식·스킵으로 표시합니다. 더하려면 말로 시키기를 씁니다.";

/** B2-31 1번: 2026-12-09 저녁 외식, 2026-12-11 점심 스킵 */
function b231(): RememberedMeal[] {
  return [
    {
      date: "2026-12-09",
      slot: "dinner",
      kind: "eat_out",
      unappliedReason: null,
    },
    { date: "2026-12-11", slot: "lunch", kind: "skip", unappliedReason: null },
  ];
}

let server: FakeServer;
let fake: RememberedFake;

function useServer(meals: RememberedMeal[]) {
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  fake = createRememberedFake(meals);
  installRememberedFake(fake, server);
}

async function openNextWeek() {
  requestPlanDay({ kind: "day", weekStart: NEXT_WEEK, day: NEXT_WEEK });
  await renderRouter("./src/app");
  await screen.findByText("다음 주 · 식단 없음");
}

const rows = () => screen.getAllByTestId("remembered-meal");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-37 1번 식단 없는 다음 주에 기억해 둔 일정 (17.1)", () => {
  it("식단 없음 화면의 새로 짜기 아래 머리말·두 칸·꼬리말. 칸은 날짜·끼니와 외식/스킵, 지우기", async () => {
    useServer(b231());
    await openNextWeek();

    const group = await screen.findByTestId("remembered-meals");
    expect(
      within(group).getByRole("header", { name: "기억해 둔 일정" }),
    ).toBeOnTheScreen();
    expect(within(group).getByText(FOOTER)).toBeOnTheScreen();
    expect(rows()).toHaveLength(2);
    expect(
      within(rows()[0] as never).getByLabelText("12월 9일 수요일 저녁, 외식"),
    ).toBeOnTheScreen();
    expect(
      within(rows()[0] as never).getByText("수 12.9 저녁"),
    ).toBeOnTheScreen();
    expect(within(rows()[1] as never).getByText("스킵")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "금 12.11 점심 기억 지우기" }),
    ).toBeOnTheScreen();
    // 빈 화면 본문과 새로 짜기는 그대로 (17.1)
    expect(screen.getByText("이 주는 아직 식단이 없습니다")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "새로 짜기" })).toBeOnTheScreen();
  });

  it("17.2: 기억이 없으면 묶음·머리말·꼬리말 모두 없다", async () => {
    useServer([]);
    await openNextWeek();
    await waitFor(() =>
      expect(server.calls).toContain(
        `GET /api/weeks/${NEXT_WEEK}/remembered-meals`,
      ),
    );

    expect(screen.queryByTestId("remembered-meals")).toBeNull();
    expect(screen.queryByText("기억해 둔 일정")).toBeNull();
  });

  it("17.2: 이번 주(식단 없음)에는 기억을 읽지도 보이지도 않는다", async () => {
    useServer(b231());
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 식단 없음");

    expect(screen.queryByTestId("remembered-meals")).toBeNull();
    expect(server.calls.some((call) => call.includes("remembered-meals"))).toBe(
      false,
    );
  });
});

describe("F2-37 2번 지우기 (17.3)", () => {
  it("금요일 점심을 지우면 확인 없이 사라지고 진동 light, 다시 나타나도 없다", async () => {
    useServer(b231());
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");

    await fireEvent.press(
      screen.getByRole("button", { name: "금 12.11 점심 기억 지우기" }),
    );

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(fake.deleted).toEqual(["2026-12-11/lunch"]);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    expect(focus).toHaveBeenCalled();
    // 앱이 다시 나타남: 서버 값 그대로 (지운 것이 없다)
    await act(async () => {
      AppState.currentState = "background";
      AppState.currentState = "active";
    });
    expect(screen.queryByText("금 12.11 점심")).toBeNull();
    focus.mockRestore();
  });

  it("마지막 칸을 지우면 묶음이 사라진다", async () => {
    useServer(b231().slice(0, 1));
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    await fireEvent.press(
      screen.getByRole("button", { name: "수 12.9 저녁 기억 지우기" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("remembered-meals")).toBeNull(),
    );
  });

  it("지우는 동안 다른 지우기와 새로 짜기를 누를 수 없다 (한 번에 하나)", async () => {
    useServer(b231());
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    let release: () => void = () => {};
    fake.holdDelete = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pressing = fireEvent.press(
      screen.getByRole("button", { name: "수 12.9 저녁 기억 지우기" }),
    );

    expect(
      await screen.findByRole("button", { name: "수 12.9 저녁 기억 지우기" }),
    ).toBeOnTheScreen();
    await waitFor(() =>
      expect(
        within(rows()[0] as never).getByText("지우는 중…"),
      ).toBeOnTheScreen(),
    );
    expect(
      screen.getByRole("button", { name: "금 12.11 점심 기억 지우기" }),
    ).toBeDisabled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "새로 짜기" })).toBeDisabled(),
    );
    await act(async () => {
      release();
      await pressing;
    });
    await waitFor(() => expect(rows()).toHaveLength(1));
  });

  it("예상 못 한 오류면 칸 그대로, 그 칸 아래 저장 실패 문구와 진동 error", async () => {
    useServer(b231());
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    fake.failDelete = true;

    await fireEvent.press(
      screen.getByRole("button", { name: "수 12.9 저녁 기억 지우기" }),
    );

    expect(
      within(rows()[0] as never).getByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(rows()).toHaveLength(2);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("2번 뒷부분: 지운 뒤 새로 짜기를 누르면 수요일 저녁만 외식으로 표시된다", async () => {
    useServer(b231());
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    await fireEvent.press(
      screen.getByRole("button", { name: "금 12.11 점심 기억 지우기" }),
    );
    await waitFor(() => expect(rows()).toHaveLength(1));
    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText("다음 주 · 초안");
    expect(server.weeks[NEXT_WEEK]?.days?.[2]).toMatchObject({
      dinner: "eat_out",
    });
    expect(server.weeks[NEXT_WEEK]?.days?.[4]?.lunch).toBeUndefined();
  });
});

describe("F2-37 3번 새로 짜기 뒤에는 칸의 외식·스킵으로만 (17.5)", () => {
  it("새로 짜기를 누르면 기억해 둔 일정 표시는 사라지고 그 칸들이 외식·스킵이다", async () => {
    useServer(b231());
    await openNextWeek();
    await screen.findByTestId("remembered-meals");
    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText("다음 주 · 초안");
    expect(screen.queryByTestId("remembered-meals")).toBeNull();
    expect(server.weeks[NEXT_WEEK]?.days?.[2]).toMatchObject({
      dinner: "eat_out",
    });
    expect(server.weeks[NEXT_WEEK]?.days?.[4]).toMatchObject({
      lunch: "skip",
    });
  });

  it("치팅 칸이 돼 표시하지 못한 일정이 있으면 초안인 동안 주 안내 줄 (B2-32 3번)", async () => {
    useServer([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: "cheat_cell",
      },
    ]);
    server.weeks[NEXT_WEEK] = { status: "draft" };
    requestPlanDay({ kind: "day", weekStart: NEXT_WEEK, day: NEXT_WEEK });
    await renderRouter("./src/app");

    expect(
      await screen.findByText(
        "기억해 둔 일정 중 수 12.9 저녁은 치팅밀이라 표시하지 못했습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("remembered-meals")).toBeNull();
  });

  it("확정된 주에는 그 안내가 없다", async () => {
    useServer([
      {
        date: "2026-12-09",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: "cheat_cell",
      },
    ]);
    server.weeks[NEXT_WEEK] = { status: "confirmed" };
    requestPlanDay({ kind: "day", weekStart: NEXT_WEEK, day: NEXT_WEEK });
    await renderRouter("./src/app");
    await screen.findByText("다음 주 · 확정됨");

    expect(screen.queryByText(/표시하지 못했습니다/)).toBeNull();
  });
});

describe("F2-37 5번 많을 때와 읽기 실패 (17.4)", () => {
  it("14끼니를 모두 읽고 그린다", async () => {
    const dates = [7, 8, 9, 10, 11, 12, 13].map(
      (day) => `2026-12-${String(day).padStart(2, "0")}`,
    );
    useServer(
      dates.flatMap((date) =>
        (["lunch", "dinner"] as const).map((slot) => ({
          date,
          slot,
          kind: "eat_out" as const,
          unappliedReason: null,
        })),
      ),
    );
    await openNextWeek();
    await screen.findByTestId("remembered-meals");

    expect(rows()).toHaveLength(14);
  });

  it("읽기가 실패하면 그 자리에 실패 알림 줄과 다시 시도, 새로 짜기는 그대로 쓸 수 있다", async () => {
    useServer(b231());
    fake.failRead = true;
    await openNextWeek();

    expect(
      await screen.findByText("기억해 둔 일정을 불러오지 못했습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "새로 짜기" })).toBeEnabled();
    fake.failRead = false;
    await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByTestId("remembered-meals")).toBeOnTheScreen();
  });
});
