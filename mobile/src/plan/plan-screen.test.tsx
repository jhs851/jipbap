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
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { shownMacros } from "../testing/shown-macros";

// 기기에 기억하는 파일 (expo-file-system). 테스트마다 비운다.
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

// 네이티브 부품(SF Symbols, @expo/ui 메뉴)이 없는 빌드처럼 그린다. 메뉴는 "…" 단추 + 동작 시트로 보인다.
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: { symbols: false, expoUi: false },
}));

// 창 크기. 기본은 작은 화면(375 × 667)의 좁은 배치다. 넓은 배치 테스트만 바꾼다.
const windowSize = { width: 375, height: 667, scale: 2, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => windowSize,
}));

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
let server: FakeServer;

function useServer(today: string) {
  server = createFakeServer(today);
  installFakeServer(server);
}

/** 앱을 열고 그 주의 식단이 그려질 때까지(주 상태 줄이 나올 때까지) 기다린다 */
async function openApp() {
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

/** 요일 칸 (VoiceOver 이름이 "{요일} {날짜}"로 시작) */
function dayCell(prefix: string) {
  return screen.getByRole("button", { name: new RegExp(`^${prefix}[ ,]`) });
}

function rememberViewedWeek(value: {
  weekStart: string;
  day: string;
  pickedOn: string;
}) {
  storedFiles.set("doc/viewed-week.json", JSON.stringify(value));
}

beforeEach(() => {
  windowSize.width = 375;
  windowSize.height = 667;
  storedFiles.clear();
  appStateListeners.clear();
});

describe("F2-03 1번 (v1 F-02 1번) 요일 줄과 고른 하루의 세 끼", () => {
  it("월~일 7칸이 보이고, 요일을 고르면 그 날의 세 끼가 보인다 (치팅·외식·스킵 포함)", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        2: { dinner: "eat_out" },
        4: { lunch: "skip" },
        6: { lunch: "cheat" },
      },
    };
    await openApp();

    const row = screen.getByTestId("day-row");
    expect(within(row).getAllByRole("button")).toHaveLength(7);
    for (const name of ["월", "화", "수", "목", "금", "토", "일"]) {
      expect(within(row).getByText(name)).toBeOnTheScreen();
    }

    // 오늘(수)이 골라져 있다: 저녁이 외식
    expect(screen.getByText("외식")).toBeOnTheScreen();
    expect(screen.getAllByText("장보기에서 빠짐")).toHaveLength(1);

    await fireEvent.press(dayCell("금 4"));
    expect(screen.getByText("스킵")).toBeOnTheScreen();

    await fireEvent.press(dayCell("일 6"));
    // 설정 탭(테스트에서는 함께 그려진다)의 머리말 "치팅밀"과 구분한다
    expect(
      within(screen.getByTestId("plan-screen")).getByText("치팅밀"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("자유 메뉴 · 요일과 끼니는 설정에서"),
    ).toBeOnTheScreen();
    // 치팅 칸에는 "…"가 없다
    expect(screen.queryByRole("button", { name: "점심 바꾸기" })).toBeNull();

    await fireEvent.press(dayCell("월 30"));
    expect(screen.getByText("소고기 안심 + 밥")).toBeOnTheScreen();
    expect(screen.getByText("셰이크 2스쿱 + 바나나")).toBeOnTheScreen();
    expect(screen.getByText("돼지 목살 구이 + 밥")).toBeOnTheScreen();
    expect(screen.getByText("650 kcal · 단백질 53 g")).toBeOnTheScreen();
  });
});

describe("F2-03 1번 (v1 F-02 2번) 하루 합계와 상태 글자", () => {
  it("월요일 안심·2스쿱 바나나·목살 → 1,685 kcal / 161 g, ✓ 기준 충족", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();

    await fireEvent.press(dayCell("월 30"));

    const summary = screen.getByTestId("day-summary");
    expect(within(summary).getByText("월 11.30")).toBeOnTheScreen();
    // 22.1 C-1: 첫 줄 오른쪽은 kcal만, 단백질은 셋째 줄 가운데
    expect(within(summary).getByText("1,685 kcal")).toBeOnTheScreen();
    expect(within(summary).getByText("✓ 기준 충족")).toBeOnTheScreen();
    expect(
      within(summary).getByText("기준 1,800 kcal · 단백질 165 g"),
    ).toBeOnTheScreen();
    expect(
      within(summary).getByText(
        shownMacros("탄수 값 없음 · 단백질 161 g · 지방 값 없음"),
      ),
    ).toBeOnTheScreen();
    expect(summary.props.accessibilityLabel).toBe(
      "월 11.30, 1,685 kcal, 기준 충족, 기준 1,800 kcal, 단백질 165 g, 탄수 값 없음, 단백질 161 g, 지방 값 없음, 참고 탄수 150 g, 지방 50 g",
    );
  });
});

describe("F2-03 1번 (v1 F-02 3번) 서버가 바꾼 기준으로 다시 판정한 값을 그대로 보인다", () => {
  it("칼로리 기준 2,000이면 월요일이 ! 칼로리 부족, 요일 칸은 칼↓", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: { 0: { verdict: { status: "missed", reasons: ["kcal_low"] } } },
    };
    await openApp();

    await fireEvent.press(dayCell("월 30"));

    expect(screen.getByText("! 칼로리 부족")).toBeOnTheScreen();
    expect(within(dayCell("월 30")).getByText("칼↓")).toBeOnTheScreen();
    expect(dayCell("월 30").props.accessibilityLabel).toBe(
      "월 30 칼, 11월 30일 월요일, 칼로리 부족",
    );
  });
});

describe("F2-03 1번 (v1 F-02 4번) 치팅이 있는 일요일은 판정 제외", () => {
  it("상태 글자가 – 판정 제외이고 기준 글자는 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 6: { lunch: "cheat" } },
    };
    await openApp();

    await fireEvent.press(dayCell("일 6"));

    expect(
      screen.getByText("– 판정 제외 · 치팅·외식·스킵이 있는 날"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^기준 1,800 kcal/)).toBeNull();
    expect(within(dayCell("일 6")).getByText("제외")).toBeOnTheScreen();
  });
});

describe("F2-03 1번 (v1 F-02 5번) 오늘 강조", () => {
  it("오늘(수)만 오늘로 강조되고 골라져 있다. 다른 요일을 골라도 오늘 표시는 남는다. 다른 주에는 오늘이 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    const today = dayCell("수 2");
    expect(today.props.accessibilityLabel).toContain(", 오늘,");
    expect(today.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText("수 12.2 · 오늘")).toBeOnTheScreen();
    const others = within(screen.getByTestId("day-row"))
      .getAllByRole("button")
      .filter((cell) => cell !== today);
    for (const cell of others) {
      expect(cell.props.accessibilityLabel).not.toContain("오늘");
    }

    await fireEvent.press(dayCell("목 3"));
    expect(dayCell("수 2").props.accessibilityLabel).toContain(", 오늘,");
    expect(dayCell("수 2").props.accessibilityState).toMatchObject({
      selected: false,
    });
    expect(dayCell("목 3").props.accessibilityState).toMatchObject({
      selected: true,
    });

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 식단 없음");
    for (const cell of within(screen.getByTestId("day-row")).getAllByRole(
      "button",
    )) {
      expect(cell.props.accessibilityLabel).not.toContain("오늘");
    }
  });
});

describe("F2-03 1번 (v1 F-02 6·7번) 주 이동과 날짜 범위", () => {
  it("이전 주 → 11.23 ~ 11.29, 거기서 다음 주 두 번 → 12.7 ~ 12.13", async () => {
    useServer("2026-12-02");
    await openApp();
    expect(screen.getByText("11.30(월) ~ 12.6(일)")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    expect(screen.getByText("11.23(월) ~ 11.29(일)")).toBeOnTheScreen();
    await screen.findByText("지난주 · 식단 없음 · 보기 전용");

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    expect(screen.getByText("12.7(월) ~ 12.13(일)")).toBeOnTheScreen();
    await screen.findByText("다음 주 · 식단 없음");
  });

  it("이전 주로 10번 가면 9.21 주가 오류 없이 보이고, 이번 주로 돌아올 수 있다", async () => {
    useServer("2026-12-02");
    await openApp();

    for (let i = 0; i < 10; i += 1) {
      await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    }
    expect(screen.getByText("9.21(월) ~ 9.27(일)")).toBeOnTheScreen();
    await screen.findByText("10주 전 · 식단 없음 · 보기 전용");
    expect(screen.queryByTestId("load-error")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "이번 주로" }));
    expect(screen.getByText("11.30(월) ~ 12.6(일)")).toBeOnTheScreen();
    await screen.findByText("이번 주 · 식단 없음");
    expect(screen.queryByRole("button", { name: "이번 주로" })).toBeNull();
  });

  it("주를 넘기는 동안 날짜 범위와 요일 날짜는 바로 바뀌고 나머지는 뼈대다 (앞 주의 메뉴가 남지 않는다)", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    expect(screen.getByText("소고기 안심 + 밥")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));

    expect(screen.getByText("12.7(월) ~ 12.13(일)")).toBeOnTheScreen();
    expect(dayCell("월 7")).toBeOnTheScreen();
    expect(screen.queryByText("소고기 안심 + 밥")).toBeNull();
    await screen.findByText("다음 주 · 식단 없음");
  });
});

describe("F2-03 1번 (v1 F-02 8번) 과거 주의 확정 식단", () => {
  it("요일 줄에 상태 표시가 보이고 요일을 고르면 세 끼·합계·상태가 보인다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-23"] = {
      status: "confirmed",
      days: { 1: { verdict: { status: "missed", reasons: ["protein_low"] } } },
    };
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 확정됨 · 보기 전용");

    expect(within(dayCell("화 24")).getByText("단↓")).toBeOnTheScreen();
    await fireEvent.press(dayCell("화 24"));
    expect(screen.getByText("화 11.24")).toBeOnTheScreen();
    expect(screen.getByText("! 단백질 부족")).toBeOnTheScreen();
    expect(screen.getByText("돼지 목살 구이 + 밥")).toBeOnTheScreen();
  });
});

describe("F2-03 1번 (v1 F-02 9·10번) 식단 없음, 과거 주 보기 전용", () => {
  it("이번 주·미래 주의 식단 없음에는 새로 짜기 버튼이 있고, 요일 칸은 –이고 누를 수 없다", async () => {
    useServer("2026-12-02");
    await openApp();

    await screen.findByText("이 주는 아직 식단이 없습니다");
    expect(
      screen.getByText("새로 짜기를 누르면 일주일 식단이 만들어집니다."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "새로 짜기" })).toBeOnTheScreen();
    const cell = dayCell("수 2");
    expect(cell.props.accessibilityLabel).toBe(
      "수 2, 12월 2일 수요일, 오늘, 식단 없음",
    );
    expect(cell.props.accessibilityState).toMatchObject({
      disabled: true,
      selected: false,
    });
    expect(within(cell).getByText("–")).toBeOnTheScreen();
  });

  it("식단이 있는 과거 주는 끼니 칸에 … 단추가 없고 보기 전용 꼬리말이 있다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-23"] = { status: "confirmed" };
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    expect(
      screen.getAllByRole("button", { name: /바꾸기$/ }).length,
    ).toBeGreaterThan(0);

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 확정됨 · 보기 전용");

    expect(screen.queryAllByRole("button", { name: /바꾸기$/ })).toHaveLength(
      0,
    );
    expect(
      screen.getByText("지난 주는 보기 전용입니다. 메뉴를 바꿀 수 없습니다."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "새로 짜기" })).toBeNull();
  });

  it("식단이 없는 과거 주에는 새로 짜기 버튼이 없다", async () => {
    useServer("2026-12-02");
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("이 주에는 식단이 없습니다");

    expect(
      screen.getByText("지난 주는 보기 전용이라 새로 짤 수 없습니다."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "새로 짜기" })).toBeNull();
  });
});

describe("F2-03 2번 (v1 F-02 11번) 앱을 처음 열면 오늘이 속한 주", () => {
  it("오늘이 일요일 12-06이면 11.30 주이고 일요일이 오늘로 골라져 있다. 다음 주로 한 번 → 12.7 주, 월요일", async () => {
    useServer("2026-12-06");
    await openApp();

    expect(screen.getByText("11.30(월) ~ 12.6(일)")).toBeOnTheScreen();
    expect(dayCell("일 6").props.accessibilityLabel).toContain(", 오늘");

    server.weeks["2026-11-30"] = { status: "confirmed" };
    server.weeks["2026-12-07"] = { status: "draft" };
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));

    expect(screen.getByText("12.7(월) ~ 12.13(일)")).toBeOnTheScreen();
    await screen.findByText("다음 주 · 초안");
    expect(dayCell("월 7").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId("day-summary").props.accessibilityLabel).toMatch(
      /^월 12\.7,/,
    );
  });

  it("오늘이 수요일 12-02여도 같은 이번 주(11.30 시작)다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();

    expect(screen.getByText("11.30(월) ~ 12.6(일)")).toBeOnTheScreen();
    await screen.findByText("이번 주 · 초안");
  });
});

describe("F2-03 1번 (v1 F-02 12번) 요일 칸의 정보와 고르기", () => {
  it("칸마다 요일·날짜·상태가 있고 단↓와 ✓는 글자로 구분된다. 목요일을 고르면 목요일이 고른 날이다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 1: { verdict: { status: "missed", reasons: ["protein_low"] } } },
    };
    await openApp();

    expect(within(dayCell("월 30")).getByText("✓")).toBeOnTheScreen();
    expect(within(dayCell("화 1")).getByText("단↓")).toBeOnTheScreen();
    expect(dayCell("화 1").props.accessibilityLabel).toBe(
      "화 1 단, 12월 1일 화요일, 단백질 부족",
    );

    await fireEvent.press(dayCell("목 3"));
    expect(dayCell("목 3").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByText("목 12.3")).toBeOnTheScreen();
  });
});

describe("F2-03 3번 초안인 주의 7일 훑어보기", () => {
  it("요일을 누르지 않아도 7줄이 보이고 점심·저녁·치팅·외식과 상태 글자가 있다. 간식은 없다", async () => {
    useServer("2026-12-06");
    server.weeks["2026-12-07"] = {
      status: "draft",
      days: {
        0: { lunch: { name: "제육볶음 + 밥", kcal: 700, proteinG: 45 } },
        2: { dinner: "eat_out" },
        6: { lunch: "cheat" },
      },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    const review = await screen.findByTestId("draft-review");

    const rows = within(review)
      .getAllByRole("button")
      .filter((row) => row.props.testID?.startsWith("draft-review-"));
    expect(rows.map((row) => row.props.testID)).toEqual([
      "draft-review-2026-12-07",
      "draft-review-2026-12-08",
      "draft-review-2026-12-09",
      "draft-review-2026-12-10",
      "draft-review-2026-12-11",
      "draft-review-2026-12-12",
      "draft-review-2026-12-13",
    ]);
    const monday = within(review).getByTestId("draft-review-2026-12-07");
    expect(within(monday).getByText("제육볶음 + 밥")).toBeOnTheScreen();
    expect(within(monday).getByText("✓")).toBeOnTheScreen();
    const sunday = within(review).getByTestId("draft-review-2026-12-13");
    expect(within(sunday).getByText("치팅밀")).toBeOnTheScreen();
    expect(within(sunday).getByText("제외")).toBeOnTheScreen();
    expect(sunday.props.accessibilityLabel).toBe(
      "일 12.13, 12월 13일 일요일, 판정 제외, 점심 치팅밀, 저녁 돼지 목살 구이 + 밥",
    );
    const wednesday = within(review).getByTestId("draft-review-2026-12-09");
    expect(within(wednesday).getByText("외식")).toBeOnTheScreen();
    expect(within(review).queryByText("셰이크 2스쿱 + 바나나")).toBeNull();

    // 줄을 누르면 그 날이 골라진다
    await fireEvent.press(wednesday);
    expect(dayCell("수 9").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });
});

describe("F2-03 4번 훑어보기 접기·펼치기", () => {
  it("접으면 줄이 안 보이고 펼치면 다시 보인다. 접은 상태는 주를 넘겨도 남는다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    server.weeks["2026-12-07"] = { status: "draft" };
    await openApp();
    const header = screen.getByRole("button", { name: "초안 훑어보기" });
    expect(header.props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId("draft-review-2026-12-02")).toBeOnTheScreen();

    await fireEvent.press(header);
    expect(screen.queryByTestId("draft-review-2026-12-02")).toBeNull();
    expect(
      screen.getByRole("button", { name: "초안 훑어보기" }).props
        .accessibilityState,
    ).toMatchObject({ expanded: false });

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 초안");
    expect(screen.queryByTestId("draft-review-2026-12-07")).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "초안 훑어보기" }),
    );
    expect(screen.getByTestId("draft-review-2026-12-07")).toBeOnTheScreen();
  });
});

describe("F2-03 5번 확정된 주, 식단 없는 주, 과거 주에는 훑어보기가 없다", () => {
  it.each([
    ["확정된 주", { status: "confirmed" } as const, "이번 주 · 확정됨"],
    ["식단 없는 주", null, "이번 주 · 식단 없음"],
  ])("%s", async (_name, spec, statusText) => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = spec;
    await openApp();
    await screen.findByText(statusText);

    expect(screen.queryByTestId("draft-review")).toBeNull();
  });

  it("과거 주는 초안이어도 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-23"] = { status: "draft" };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 초안 · 보기 전용");

    expect(screen.queryByTestId("draft-review")).toBeNull();
  });
});

describe("F2-03 공통: 로딩·오류·다시 불러오기 (design-v2 1.11, 2.10)", () => {
  it("처음 불러오기에 실패하면 오류 화면이고, 다시 시도로 불러온다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    server.failPlan = true;
    await renderRouter(APP_DIR);

    await screen.findByText("화면을 불러오지 못했습니다");
    expect(
      screen.getByText(/잠시 뒤 다시 시도해 주세요\. 여러 번 해도 같으면/),
    ).toBeOnTheScreen();

    server.failPlan = false;
    await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));
    await screen.findByText("이번 주 · 초안");
    expect(screen.queryByText("화면을 불러오지 못했습니다")).toBeNull();
  });

  it("보여줄 주를 처음 묻지 못하면 오류 화면이고, 다시 시도로 불러온다", async () => {
    useServer("2026-12-02");
    server.failWeekToShow = true;
    await renderRouter(APP_DIR);

    // 식단·장보기 탭이 모두 오류 화면이다. 식단 쪽(먼저 그려진 것)의 다시 시도를 누른다
    await screen.findAllByText("화면을 불러오지 못했습니다");
    server.failWeekToShow = false;
    await fireEvent.press(
      screen.getAllByRole("button", { name: "다시 시도" })[0],
    );
    await screen.findByTestId("day-row");
  });

  it("보이는 내용이 있는데 다시 불러오기에 실패하면 내용은 그대로이고 알림 줄이 나온다. 요일을 바꾸면 사라진다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    expect(screen.getByText("소고기 안심 + 밥")).toBeOnTheScreen();

    server.failPlan = true;
    await reappear();

    await screen.findByText(
      "새로 불러오지 못했습니다. 지금 보이는 내용은 마지막으로 불러온 것입니다.",
    );
    expect(screen.getByText("소고기 안심 + 밥")).toBeOnTheScreen();

    await fireEvent.press(dayCell("목 3"));
    expect(
      screen.queryByText(
        "새로 불러오지 못했습니다. 지금 보이는 내용은 마지막으로 불러온 것입니다.",
      ),
    ).toBeNull();
  });

  it("알림 줄의 다시 시도가 성공하면 알림 줄이 사라진다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    server.failPlan = true;
    await reappear();
    await screen.findByText(/새로 불러오지 못했습니다/);

    server.failPlan = false;
    await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));

    await waitFor(() =>
      expect(screen.queryByText(/새로 불러오지 못했습니다/)).toBeNull(),
    );
  });
});

describe("Q52 보던 주·고른 요일 유지 (design-v2 1.3)", () => {
  it("같은 날 앱을 다시 열면 기억한 주와 요일이 보인다", async () => {
    useServer("2026-12-06");
    server.weeks["2026-12-07"] = { status: "draft" };
    rememberViewedWeek({
      weekStart: "2026-12-07",
      day: "2026-12-10",
      pickedOn: "2026-12-06",
    });
    await openApp();

    expect(screen.getByText("12.7(월) ~ 12.13(일)")).toBeOnTheScreen();
    await screen.findByText("다음 주 · 초안");
    expect(dayCell("목 10").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("날짜가 바뀐 뒤 다시 열면 오늘이 속한 주와 오늘이다", async () => {
    useServer("2026-12-03");
    rememberViewedWeek({
      weekStart: "2026-12-14",
      day: "2026-12-14",
      pickedOn: "2026-12-02",
    });
    await openApp();

    expect(screen.getByText("11.30(월) ~ 12.6(일)")).toBeOnTheScreen();
    expect(dayCell("목 3").props.accessibilityLabel).toContain(", 오늘");
  });

  it("주와 요일을 고르면 그 날짜와 함께 기억한다", async () => {
    useServer("2026-12-06");
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));

    expect(JSON.parse(storedFiles.get("doc/viewed-week.json") ?? "")).toEqual({
      weekStart: "2026-12-07",
      day: "2026-12-07",
      pickedOn: "2026-12-06",
    });
  });

  it("앱이 다시 나타났을 때 같은 날이면 그대로, 날짜가 바뀌었으면 오늘 주와 오늘이다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-12-14"] = { status: "draft" };
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("2주 뒤 · 초안");

    await reappear();
    expect(screen.getByText("12.14(월) ~ 12.20(일)")).toBeOnTheScreen();

    server.today = "2026-12-03";
    await reappear();
    await screen.findByText("이번 주 · 확정됨");
    expect(dayCell("목 3").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it("탭을 옮겨 다녀와도 보던 주가 그대로다", async () => {
    useServer("2026-12-06");
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));

    await act(async () => router.navigate("/settings"));
    await act(async () => router.navigate("/"));

    expect(screen.getByText("12.7(월) ~ 12.13(일)")).toBeOnTheScreen();
  });
});

describe("design-v2 2.12 넓은 배치 (iPhone Duo 안쪽 화면): 두 칸", () => {
  it("창 폭이 600 이상이면 왼쪽 주 칸(주 이동·상태·훑어보기·요일 줄), 오른쪽 하루 칸(요약·끼니)이다", async () => {
    windowSize.width = 890;
    windowSize.height = 626;
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();

    const weekColumn = screen.getByTestId("plan-week-column");
    const dayColumn = screen.getByTestId("plan-day-column");
    expect(
      within(weekColumn).getByText("11.30(월) ~ 12.6(일)"),
    ).toBeOnTheScreen();
    expect(within(weekColumn).getByTestId("draft-review")).toBeOnTheScreen();
    expect(within(weekColumn).getByTestId("day-row")).toBeOnTheScreen();
    expect(within(dayColumn).getByTestId("day-summary")).toBeOnTheScreen();
    expect(within(dayColumn).getByText("소고기 안심 + 밥")).toBeOnTheScreen();

    // 훑어보기 줄을 누르면 하루 칸이 그 날로 바뀐다
    await fireEvent.press(
      within(weekColumn).getByTestId("draft-review-2026-12-05"),
    );
    // 하루 칸은 고른 날마다 새로 그려진다 (맨 위에서 시작, 2.12)
    expect(
      within(screen.getByTestId("plan-day-column")).getByText("토 12.5"),
    ).toBeOnTheScreen();
  });

  it("창 폭이 600보다 좁으면(바깥 화면 등) 한 칸이다", async () => {
    windowSize.width = 466;
    windowSize.height = 678;
    useServer("2026-12-02");
    await openApp();

    expect(screen.queryByTestId("plan-week-column")).toBeNull();
    expect(screen.getByTestId("plan-screen")).toBeOnTheScreen();
  });
});

describe("design-v2 2.10 로딩", () => {
  it("서버의 오늘을 받기 전에는 뼈대만 보인다", async () => {
    useServer("2026-12-02");
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });
    await renderRouter(APP_DIR);

    expect(screen.getByTestId("plan-initial-skeleton")).toBeOnTheScreen();
    server.hold = null;
    await act(async () => release());
    await screen.findByText("이번 주 · 식단 없음");
    expect(screen.queryByTestId("plan-initial-skeleton")).toBeNull();
  });
});

describe("F2-03 7번 (구현 뒤 추가된 조건) 연도를 넘는 주", () => {
  it("오늘 2027-01-03(일): 이번 주는 2026.12.28(월) ~ 2027.1.3(일), 다음 주는 2027-01-04 주, 앞 주는 2026-12-21 주", async () => {
    useServer("2027-01-03");
    await openApp();
    expect(screen.getByText("2026.12.28(월) ~ 2027.1.3(일)")).toBeOnTheScreen();
    expect(dayCell("일 3").props.accessibilityLabel).toContain("오늘");

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 식단 없음");
    expect(screen.getByText("1.4(월) ~ 1.10(일)")).toBeOnTheScreen();
    expect(server.calls).toContain("GET /api/weeks/2027-01-04/plan");

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 식단 없음 · 보기 전용");
    expect(
      screen.getByText("2026.12.21(월) ~ 2026.12.27(일)"),
    ).toBeOnTheScreen();
    expect(server.calls).toContain("GET /api/weeks/2026-12-21/plan");
  });
});

describe("F2-03 8번 (구현 뒤 추가된 조건) 가장 긴 메뉴 이름과 기준을 못 맞춘 날", () => {
  // 레시피 이름 최대 길이 40자 (v1 L2, 레시피 폼 maxLength)
  const LONGEST =
    "가나다라마바사아자차카타파하 소고기 안심 스테이크와 구운 채소 + 현미밥";

  it("고른 하루와 7일 검토 목록에서 이름을 자르지 않고 그대로 보이고, 사유가 글자로 보인다", async () => {
    expect(LONGEST.length).toBeLessThanOrEqual(40);
    useServer("2026-12-02");
    server.weeks["2026-12-07"] = {
      status: "draft",
      days: {
        2: {
          lunch: { name: LONGEST, kcal: 650, proteinG: 40 },
          verdict: { status: "missed", reasons: ["protein_low"] },
        },
      },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 초안");

    const row = screen.getByTestId("draft-review-2026-12-09");
    expect(within(row).getByText(LONGEST)).toBeOnTheScreen();
    expect(within(row).getByText(LONGEST).props.numberOfLines).toBeUndefined();
    expect(row.props.accessibilityLabel).toContain("단백질 부족");

    await fireEvent.press(row);
    expect(screen.getByText("! 단백질 부족")).toBeOnTheScreen();
    const names = screen.getAllByText(LONGEST);
    for (const name of names) {
      expect(name.props.numberOfLines).toBeUndefined();
    }
  });
});

describe("F2-20 1·2·4·5·7번 + F2-42 고른 하루의 탄수·단백질·지방 (design-v2 13.2, 22.1)", () => {
  it("셋째 줄에 탄수·단백질·지방과 탄수·지방 추정 알약, 오른쪽에 참고값. 상태 문구는 칼로리·단백질로만 정해진 그대로", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: { 0: { carbFat: { carbG: 168, fatG: 61, estimated: true } } },
    };
    await openApp();
    await fireEvent.press(dayCell("월 30"));

    const summary = screen.getByTestId("day-summary");
    const macros = within(summary).getByText(
      shownMacros("탄수 168 g · 단백질 161 g · 지방 61 g"),
    );
    // 넘치면 `·` 다음에서만 줄이 바뀌게 덩어리 안은 줄을 바꾸지 않는 빈칸 (22.1)
    expect(macros.props.children).toBe(
      "탄수\u00A0168\u00A0g · 단백질\u00A0161\u00A0g · 지방\u00A061\u00A0g",
    );
    expect(macros.props.lineBreakStrategyIOS).toBe("hangul-word");
    expect(within(summary).getByText("탄수·지방 추정")).toBeOnTheScreen();
    expect(
      within(summary).getByText("참고 탄수 150 g · 지방 50 g"),
    ).toBeOnTheScreen();
    expect(within(summary).getByText("✓ 기준 충족")).toBeOnTheScreen();
    // VoiceOver: 칼로리, 탄수, 단백질, 지방 순서 (F2-42 4번)
    expect(summary.props.accessibilityLabel).toBe(
      "월 11.30, 1,685 kcal, 기준 충족, 기준 1,800 kcal, 단백질 165 g, 탄수 168 g, 단백질 161 g, 지방 61 g, 탄수와 지방은 추정값, 참고 탄수 150 g, 지방 50 g",
    );
  });

  it("값이 없는 영양소만 값 없음, 0은 0 g, 판정 제외인 날은 참고값이 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        0: { carbFat: { carbG: null, fatG: 61, estimated: false } },
        1: {
          lunch: "eat_out",
          snack: "skip",
          dinner: "cheat",
          carbFat: { carbG: 0, fatG: 0, estimated: false },
        },
      },
    };
    await openApp();

    await fireEvent.press(dayCell("월 30"));
    // 값 없음은 그 자리만, 단백질 자리를 밀어내지 않는다 (F2-42 2번)
    expect(
      screen.getByText(shownMacros("탄수 값 없음 · 단백질 161 g · 지방 61 g")),
    ).toBeOnTheScreen();
    expect(screen.queryByText("탄수·지방 추정")).toBeNull();

    await fireEvent.press(dayCell("화 1"));
    const summary = screen.getByTestId("day-summary");
    expect(
      within(summary).getByText(
        shownMacros("탄수 0 g · 단백질 0 g · 지방 0 g"),
      ),
    ).toBeOnTheScreen();
    expect(within(summary).queryByText(/^참고/)).toBeNull();
  });

  it("설정의 탄수 참고값이 140이면 참고 140 g으로 보인다 (서버가 주는 지금 참고값)", async () => {
    useServer("2026-12-02");
    server.settings = { ...server.settings, dailyCarbG: 140 };
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();

    expect(
      within(screen.getByTestId("day-summary")).getByText(
        "참고 탄수 140 g · 지방 50 g",
      ),
    ).toBeOnTheScreen();
  });
});

describe("qa BUG2-10 가장 큰 손쉬운 사용 글자(AX5, 배율 약 3.1)의 주 이동 줄·주 상태 줄 (design-v2 1.5)", () => {
  afterEach(() => {
    windowSize.fontScale = 1;
  });

  it("날짜 범위는 ~ 뒤에서 두 줄이고 화살표는 그 아래 줄, 주 상태는 덩어리마다 한 줄이고 이번 주로는 아래 줄 (2.3, 2026-12-01 고침)", async () => {
    windowSize.fontScale = 3.1;
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    server.weeks["2026-12-07"] = { status: "draft" };
    // 큰 글자에서는 주 상태가 덩어리마다 한 줄이라 openApp의 " · " 대기 대신 이 줄을 기다린다
    await renderRouter(APP_DIR);
    await screen.findByText(/^이번 주\s초안$/);

    const range = screen.getByText(/^11\.30\(월\) ~/);
    expect(range.props.children).toBe("11.30(월) ~\n12.6(일)");

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    const status = await screen.findByText(/^다음 주\s초안$/);
    expect(status.props.children).toBe("다음 주\n초안");
    expect(screen.getByRole("button", { name: "이번 주로" })).toBeOnTheScreen();
  });

  it("기본 크기에서는 날짜 범위가 한 줄이다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();

    expect(screen.getByText(/^11\.30\(월\) ~/).props.children).toBe(
      "11.30(월) ~ 12.6(일)",
    );
  });
});
