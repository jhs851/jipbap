/**
 * 앱이 위젯에 타임라인을 넘기는 때 (F2-15·F2-16, docs/design-v2.md 10장)와 위젯을 눌러 들어왔을 때 (10.5).
 * 위젯이 그린 모양은 시뮬레이터·실기기에서 본다. 여기서는 앱이 넘긴 값을 본다 (expo-widgets 대역, testing/native-module-mocks.ts).
 */
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { AppState, type AppStateStatus } from "react-native";
import { daysBetween, weekStartOf } from "../../../domain/date.ts";
import { redirectSystemPath } from "../app/+native-intent";
import { requestPlanDay } from "../navigation/plan-day-request";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { kstInstant } from "../time/kst-instant";
import { showOptionsSheet } from "../ui/show-options-sheet";
import type { TodayTimelineEntry } from "./build-today-timeline";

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

// 위젯 네이티브 부분은 있는 빌드, 메뉴·아이콘은 동작 시트 대신 그리기
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: false,
    widgets: true,
  },
}));
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));

const { __state: widgets } = jest.requireMock<{
  __state: { timelines: TodayTimelineEntry[][] };
}>("expo-widgets");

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

const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");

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

/** 마지막으로 넘긴 타임라인에서 그 순간 위젯이 보일 값 */
function widgetAt(at: Date) {
  const timeline = widgets.timelines.at(-1);
  if (timeline === undefined) throw new Error("타임라인을 넘기지 않았다");
  const shown = timeline.filter((entry) => entry.date <= at).at(-1);
  if (shown === undefined) throw new Error("보일 칸이 없다");
  return shown.props;
}

function lunchNameAt(at: Date) {
  const { content } = widgetAt(at);
  return content.kind === "plan" ? content.meals[0].name : content.kind;
}

beforeEach(() => {
  storedFiles.clear();
  widgets.timelines = [];
  appStateListeners.clear();
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe("F2-15 앱이 위젯에 오늘 식단을 넘긴다", () => {
  it("앱을 열면 이번 주·다음 주를 읽어 오늘부터 타임라인을 넘긴다", async () => {
    // 폰 시계를 서버의 오늘(2026-11-30 주) 안에 고정한다. 실제 시계로 두면 2026-12-07부터 "지금" 칸이 다음 주(식단 없음)가 된다
    jest.useFakeTimers({ now: kstInstant("2026-11-30", "10:00") });
    useServer("2026-11-30");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    await waitFor(() => expect(widgets.timelines.length).toBeGreaterThan(0));
    expect(server.calls).toContain("GET /api/weeks/2026-12-07/plan");
    const now = new Date();
    const { content } = widgetAt(now);
    // 지금 순간의 칸 (첫 칸은 폰 시계의 지금부터 보인다)
    expect(content.kind).toBe("plan");
    // 다음 주는 식단이 없다고 읽었으므로 다음 주 월요일은 "식단 없음"
    expect(widgetAt(kstInstant("2026-12-07", "09:00")).content.kind).toBe(
      "noPlan",
    );
  });

  it("F2-15 3번: 이번 주에 식단이 없으면 식단 없음", async () => {
    // 폰 시계를 서버의 오늘 주 안에 고정한다. 실제 시계로 두면 2026-12-14부터 "지금" 칸이 넘긴 두 주 뒤(unknown)가 된다 (F3-57)
    jest.useFakeTimers({ now: kstInstant("2026-11-30", "10:00") });
    useServer("2026-11-30");
    await openApp();

    await waitFor(() => expect(widgets.timelines.length).toBeGreaterThan(0));
    expect(widgetAt(new Date()).content.kind).toBe("noPlan");
  });

  it("이번 주를 읽지 못하면 넘기지 않는다 (위젯은 전에 넘긴 값 그대로)", async () => {
    useServer("2026-11-30");
    server.failPlan = true;
    await renderRouter(APP_DIR);
    await screen.findByText("다시 시도");

    expect(widgets.timelines).toEqual([]);
  });
});

/** 폰 시계의 지금이 한국으로 며칠인가 (타임라인은 폰 시계의 "지금"부터 시작하므로 F2-16 테스트는 서버의 오늘을 이 날로 둔다) */
function kstToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe("F2-16 위젯 갱신", () => {
  it("1번: 앱에서 오늘 점심을 교체하면 바뀐 메뉴와 다시 계산된 합계로 다시 넘긴다", async () => {
    const today = kstToday();
    const weekStart = weekStartOf(today);
    useServer(today);
    server.weeks[weekStart] = {
      status: "draft",
      days: {
        [daysBetween(weekStart, today)]: {
          candidates: {
            lunch: [{ name: "연어 구이 + 밥", kcal: 700, proteinG: 50 }],
          },
        },
      },
    };
    await openApp();
    await waitFor(() => expect(widgets.timelines.length).toBeGreaterThan(0));
    expect(lunchNameAt(new Date())).toBe("소고기 안심 + 밥");

    showOptionsSheetMock.mockImplementationOnce((_labels, onPick) => onPick(0));
    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));
    const sheet = await screen.findByTestId("swap-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^연어 구이 \+ 밥/ }),
    );

    await waitFor(() => expect(lunchNameAt(new Date())).toBe("연어 구이 + 밥"));
    const content = widgetAt(new Date()).content;
    // 서버가 다시 계산한 합계: 700 + 340 + 695, 50 + 50 + 58
    expect(content.kind === "plan" && content.kcal).toBe("1,735");
    expect(content.kind === "plan" && content.protein).toBe("단백질 158 g");
  });

  it("3번: 앱 밖에서 오늘 식단이 바뀌면 앱이 다시 나타날 때 반영된다", async () => {
    const today = kstToday();
    const weekStart = weekStartOf(today);
    useServer(today);
    server.weeks[weekStart] = { status: "confirmed" };
    await openApp();
    await waitFor(() => expect(widgets.timelines.length).toBeGreaterThan(0));

    server.weeks[weekStart] = {
      status: "confirmed",
      days: { [daysBetween(weekStart, today)]: { lunch: "eat_out" } },
    };
    await reappear();

    await waitFor(() => expect(lunchNameAt(new Date())).toBe("외식"));
  });
});

describe("F2-15 4번 위젯을 누르면 식단 탭, 오늘이 속한 주, 오늘 (10.5)", () => {
  it("위젯 주소는 식단 탭 주소로 바뀐다", () => {
    expect(redirectSystemPath({ path: "jipbap://today", initial: true })).toBe(
      "/",
    );
    expect(redirectSystemPath({ path: "/recipes", initial: false })).toBe(
      "/recipes",
    );
  });

  it("다른 주를 보며 설정 탭에 있다가 위젯으로 들어오면 오늘이 속한 주의 오늘이 골라진다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 식단 없음");
    await act(async () => router.navigate("/settings"));

    // 시스템이 위젯 주소를 넘기면 +native-intent가 부탁하고 "/"로 간다
    await act(async () => {
      redirectSystemPath({ path: "jipbap://today", initial: false });
      router.navigate("/");
    });

    await screen.findByText("이번 주 · 확정됨");
    expect(
      screen.getByRole("button", { name: /^수 2[ ,].*오늘/ }).props
        .accessibilityState,
    ).toMatchObject({ selected: true });
  });

  it("알림이 가리키는 주·요일로 들어온다 (11.3과 같은 길)", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    server.weeks["2026-12-07"] = { status: "draft" };
    await openApp();

    await act(async () => {
      requestPlanDay({
        kind: "day",
        weekStart: "2026-12-07",
        day: "2026-12-07",
      });
    });

    await screen.findByText("다음 주 · 초안");
    expect(
      screen.getByRole("button", { name: /^월 7[ ,]/ }).props
        .accessibilityState,
    ).toMatchObject({ selected: true });
  });
});
