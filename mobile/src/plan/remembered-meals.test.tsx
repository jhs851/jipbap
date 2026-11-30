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
  "이 주 식단을 처음 만들 때(그 전 일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니들을 외식·스킵으로 표시합니다. 더하려면 말로 시키기를 씁니다.";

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

  it("17.2: 이번 주(식단 없음)에는 그 주의 기억 묶음을 읽지도 보이지도 않는다 (다른 주 기억 줄만, 22.5)", async () => {
    useServer(b231());
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 식단 없음");

    expect(
      await screen.findByTestId("other-weeks-remembered"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("remembered-meals")).toBeNull();
    expect(
      server.calls.some(
        (call) =>
          call.startsWith("GET /api/weeks/") &&
          call.includes("remembered-meals"),
      ),
    ).toBe(false);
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

describe("F2-46 B-7 기억해 둔 일정: 4주 범위 (design-v2 22.5)", () => {
  /** B2-41 1번: 오늘 12.6(일), 12.14·12.21·12.28 주에 하나씩 */
  function fourWeeks(): RememberedMeal[] {
    return [
      {
        date: "2026-12-16",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
      {
        date: "2026-12-22",
        slot: "lunch",
        kind: "skip",
        unappliedReason: null,
      },
      {
        date: "2026-12-23",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
      {
        date: "2026-12-30",
        slot: "dinner",
        kind: "eat_out",
        unappliedReason: null,
      },
    ];
  }

  async function openWeek(weekStart: string, label: string) {
    requestPlanDay({ kind: "day", weekStart, day: weekStart });
    await renderRouter("./src/app");
    await screen.findByText(`${label} · 식단 없음`);
  }

  it.each([
    ["2026-12-14", "2주 뒤", ["수 12.16 저녁"]],
    ["2026-12-21", "3주 뒤", ["화 12.22 점심", "수 12.23 저녁"]],
    ["2026-12-28", "4주 뒤", ["수 12.30 저녁"]],
  ])(
    "1번: %s 주(%s)의 식단 없음 화면에 그 주의 기억이 F2-37과 같은 모양으로 보이고 지울 수 있다",
    async (weekStart, label, meals) => {
      useServer(fourWeeks());
      await openWeek(weekStart, label);

      const group = await screen.findByTestId("remembered-meals");
      expect(rows()).toHaveLength(meals.length);
      for (const meal of meals) {
        expect(within(group).getByText(meal)).toBeOnTheScreen();
      }
      await fireEvent.press(
        screen.getByRole("button", { name: `${meals[0]} 기억 지우기` }),
      );
      await waitFor(() =>
        expect(screen.queryAllByTestId("remembered-meal")).toHaveLength(
          meals.length - 1,
        ),
      );
    },
  );

  it("22.5: 다른 주에도 기억이 있으면 꼬리말 아래 주마다 버튼, 누르면 그 주로 넘어간다", async () => {
    useServer([...b231(), ...fourWeeks()]);
    await openNextWeek();
    await screen.findByTestId("remembered-meals");

    const line = await screen.findByTestId("other-weeks-remembered");
    expect(
      within(line).getByText("다른 주에도 기억해 둔 일정이 있습니다: "),
    ).toBeOnTheScreen();
    // 보고 있는 주(12.7 주)는 빼고 날짜 순
    expect(
      within(line)
        .getAllByRole("button")
        .map((button) => button.props.accessibilityLabel),
    ).toEqual([
      "12.14(월) ~ 12.20(일) 1개, 그 주로 가기",
      "12.21(월) ~ 12.27(일) 2개, 그 주로 가기",
      "2026.12.28(월) ~ 2027.1.3(일) 1개, 그 주로 가기",
    ]);

    await fireEvent.press(
      within(line).getByRole("button", {
        name: "12.21(월) ~ 12.27(일) 2개, 그 주로 가기",
      }),
    );
    await screen.findByText("3주 뒤 · 식단 없음");
    await waitFor(() => expect(rows()).toHaveLength(2));
  });

  it("22.5: 보고 있는 주에는 기억이 없고 다른 주에만 있으면 묶음 없이 그 한 줄만", async () => {
    useServer(fourWeeks());
    await openNextWeek();

    expect(
      await screen.findByTestId("other-weeks-remembered"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("remembered-meals")).toBeNull();
  });

  it("22.5: 다른 주에 기억이 없으면 그 줄이 없다", async () => {
    useServer([]);
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 확정됨");
    await waitFor(() =>
      expect(server.calls).toContain("GET /api/remembered-meals"),
    );

    expect(screen.queryByTestId("other-weeks-remembered")).toBeNull();
  });

  it("22.5: 이번 주를 볼 때도(식단이 있어도) 끼니 묶음 아래에 보인다", async () => {
    useServer(fourWeeks());
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await renderRouter("./src/app");
    await screen.findByText("이번 주 · 확정됨");

    expect(
      await screen.findByTestId("other-weeks-remembered"),
    ).toBeOnTheScreen();
  });

  it("22.5-1 4번: 식단이 있는 미래 주에서도 보이고, 과거 주에는 없다", async () => {
    useServer(fourWeeks());
    server.weeks[NEXT_WEEK] = { status: "draft" };
    server.weeks["2026-11-23"] = { status: "confirmed" };
    requestPlanDay({ kind: "day", weekStart: NEXT_WEEK, day: NEXT_WEEK });
    await renderRouter("./src/app");
    await screen.findByText("다음 주 · 초안");
    expect(
      await screen.findByTestId("other-weeks-remembered"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findAllByText(/^지난주/);
    expect(screen.queryByTestId("other-weeks-remembered")).toBeNull();
  });
});
