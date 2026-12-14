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
import { Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import type { PlanHeaderToolbar } from "./plan-header-toolbar";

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

/** 동작 시트에서 index번 항목을 고른다 */
function pickFromActionSheet(index: number) {
  showOptionsSheetMock.mockImplementationOnce((_labels, onPick) =>
    onPick(index),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-04 1번 (v1 F-03 1번) 식단이 없는 주에서 새로 짜기", () => {
  it("빈 화면의 새로 짜기를 누르면 확인 없이 초안이 만들어지고 7일이 채워진다. 진동 success", async () => {
    useServer("2026-12-02");
    const alert = jest.spyOn(Alert, "alert");
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText("이번 주 · 초안");
    expect(alert).not.toHaveBeenCalled();
    expect(server.calls).toContain(
      "POST /api/weeks/2026-11-30/plan/regenerate",
    );
    expect(within(dayCell("월 30")).getByText("✓")).toBeOnTheScreen();
    expect(screen.getByTestId("draft-review")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    // 고른 요일은 그 주의 기본 요일(이번 주는 오늘)
    expect(dayCell("수 2").props.accessibilityState).toMatchObject({
      selected: true,
    });
  });
});

describe("F2-04 1번 (v1 F-03 2번) 초안이 있는 주는 경고창으로 확인한 뒤 새로 짠다", () => {
  it("경고창의 문구가 명세대로이고, 새로 짜기를 고르면 새 초안이다. 외식 칸은 서버가 남긴다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: { 2: { dinner: "eat_out" } },
    };
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[1]?.onPress?.();
      });
    await openApp();

    await fireEvent.press(
      screen.getByRole("button", { name: "막대 새로 짜기" }),
    );

    expect(alert).toHaveBeenCalledWith(
      "식단을 새로 짤까요?",
      "지금 초안의 메뉴가 모두 바뀝니다. 외식·스킵으로 표시한 끼니는 그대로 남습니다.",
      [
        { text: "취소", style: "cancel" },
        expect.objectContaining({ text: "새로 짜기" }),
      ],
    );
    await waitFor(() =>
      expect(server.calls).toContain(
        "POST /api/weeks/2026-11-30/plan/regenerate",
      ),
    );
    // 수요일(오늘) 저녁 외식이 남아 있다
    expect(
      (await screen.findAllByText("장보기에서 빠짐")).length,
    ).toBeGreaterThan(0);
  });

  it("경고창에서 취소하면 아무것도 보내지 않는다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[0]?.onPress?.();
      });
    await openApp();

    await fireEvent.press(
      screen.getByRole("button", { name: "막대 새로 짜기" }),
    );

    expect(server.calls.filter((call) => call.startsWith("POST"))).toEqual([]);
  });
});

describe("F2-04 1번 (v1 F-03 3번) 확정", () => {
  it("확정하면 확정됨이 보이고 훑어보기가 사라지며 완료 알림, 진동 success. 장보기로 가면 장보기 탭이다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();
    expect(screen.getByTestId("draft-review")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));

    await screen.findByText("이번 주 · 확정됨");
    expect(screen.queryByTestId("draft-review")).toBeNull();
    expect(
      screen.getByText("확정했습니다. 장보기 목록이 만들어졌습니다."),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );

    await fireEvent.press(screen.getByRole("button", { name: "막대 장보기" }));
    expect(screen.getByTestId("shopping-screen")).toBeOnTheScreen();
  });
});

describe("F2-04 1번 (v1 F-03 4번) 확정된 주", () => {
  it("새로 짜기는 누를 수 없고 끼니의 … 메뉴(교체)는 누를 수 있다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    expect(
      screen.getByRole("button", { name: "막대 새로 짜기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(
      screen.getByRole("button", { name: "점심 바꾸기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: false });
  });
});

describe("F2-04 1번 (v1 F-03 5번) 짜는 중과 실패", () => {
  it("짜는 동안 진행 알림과 짜는 중… 버튼이 보이고 다시 누를 수 없다", async () => {
    useServer("2026-12-02");
    let release = () => {};
    await openApp();
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    expect(screen.getByText("식단을 짜는 중…")).toBeOnTheScreen();
    const busy = screen.getByRole("button", { name: "짜는 중…" });
    expect(busy.props.accessibilityState).toMatchObject({ disabled: true });
    server.hold = null;
    await act(async () => release());
    await screen.findByText("이번 주 · 초안");
    expect(screen.queryByText("식단을 짜는 중…")).toBeNull();
  });

  it("예상 못 한 오류면 화면은 그대로이고 저장 실패 문구, 진동 error", async () => {
    useServer("2026-12-02");
    await openApp();
    server.failWrites = true;

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(screen.getByText("이 주는 아직 식단이 없습니다")).toBeOnTheScreen();
    expect(screen.queryByTestId("load-error")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
    expect(
      screen.getByRole("button", { name: "새로 짜기" }).props
        .accessibilityState,
    ).toMatchObject({ disabled: false });
  });

  it.each([
    ["confirmed_week", "확정한 주는 새로 짤 수 없습니다."],
    [
      "lunch_recipes_too_few",
      "점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
    ],
    [
      "invalid_input",
      "지금은 할 수 없는 동작입니다. 화면을 아래로 당겨 새로 고친 뒤 다시 시도해 주세요.",
    ],
  ])("거절 %s → 2.9의 문구", async (reason, text) => {
    useServer("2026-12-02");
    await openApp();
    server.refuseWith = reason;

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText(text);
  });
});

describe("F2-04 1번 (v1 F-03 6번) 기준을 맞추지 못한 날이 있는 결과", () => {
  it("알림 줄에 날 수가 나오고 진동 warning", async () => {
    useServer("2026-12-02");
    await openApp();
    server.missedDayCount = 2;
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: { 1: { verdict: { status: "missed", reasons: ["protein_low"] } } },
    };

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText(
      "기준을 맞추지 못한 날이 2일 있습니다. 레시피를 고르게 쓰면서 기준에 가장 가까운 식단으로 채웠습니다. 요일 줄에 표시된 날을 확인하고, 필요하면 끼니를 교체해 주세요.",
    );
    expect(within(dayCell("화 1")).getByText("단↓")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });

  it("F3-71: 1일이면 같은 문장에 1일 (v2 2.7 5번)", async () => {
    useServer("2026-12-02");
    await openApp();
    server.missedDayCount = 1;

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await screen.findByText(
      "기준을 맞추지 못한 날이 1일 있습니다. 레시피를 고르게 쓰면서 기준에 가장 가까운 식단으로 채웠습니다. 요일 줄에 표시된 날을 확인하고, 필요하면 끼니를 교체해 주세요.",
    );
  });

  it.each([
    ["0일", 0],
    ["값이 빠진 응답", null],
  ])("F3-71: %s이면 알림 없이 성공 진동, 화면이 그대로", async (_, count) => {
    useServer("2026-12-02");
    await openApp();
    server.missedDayCount = count;

    await fireEvent.press(screen.getByRole("button", { name: "새로 짜기" }));

    await waitFor(() =>
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success,
      ),
    );
    expect(screen.queryByText(/기준을 맞추지 못한 날이/)).toBeNull();
    expect(screen.getByTestId("plan-screen")).toBeOnTheScreen();
  });
});

describe("F2-04 3번 확정하면 7일 훑어보기가 사라진다 / 과거 주에는 막대 단추가 없다", () => {
  it("과거 주와 식단 없는 주에는 막대 단추가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-23"] = { status: "draft" };
    await openApp();
    expect(screen.queryByRole("button", { name: "막대 확정" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));
    await screen.findByText("지난주 · 초안 · 보기 전용");
    expect(screen.queryByRole("button", { name: "막대 확정" })).toBeNull();
  });
});

describe("F2-05 끼니 교체", () => {
  function weekWithCandidates() {
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        1: {
          lunch: { name: "오징어볶음 + 밥", kcal: 600, proteinG: 45 },
          candidates: {
            lunch: [
              { name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
              {
                name: "소고기 등심 + 밥",
                kcal: 720,
                proteinG: 60,
                snackTo: "셰이크 2스쿱 + 사과",
              },
            ],
          },
        },
      },
    };
  }

  async function openSwap(day: string, slotLabel: string) {
    await fireEvent.press(dayCell(day));
    pickFromActionSheet(0);
    await fireEvent.press(
      screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
    );
    return screen.findByTestId("swap-sheet");
  }

  it("2번: … 메뉴를 열면 교체가 있고, 칸 안에 교체 버튼이 늘 보이지는 않는다", async () => {
    useServer("2026-12-02");
    weekWithCandidates();
    await openApp();
    expect(screen.queryByRole("button", { name: "교체" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));

    // 오늘 점심이라 먹은 뒤 평가 구획이 이어진다 (F2-18)
    expect(showOptionsSheetMock).toHaveBeenCalledWith(
      [
        "교체",
        "외식으로 표시",
        "스킵으로 표시",
        "레시피 보기",
        "또 먹을래",
        "별로",
      ],
      expect.any(Function),
    );
  });

  it("1번 (v1 F-04 1·2번): 후보 목록은 서버가 준 것이고, 고르면 저장되고 시트가 닫히며 그 칸이 바뀐다. 진동 light", async () => {
    useServer("2026-12-02");
    weekWithCandidates();
    await openApp();

    const sheet = await openSwap("화 1", "점심");
    // 머리(제목·닫기)는 스크롤 밖 고정 영역이다 (design-v3 33.2-1)
    expect(screen.getByRole("header", { name: "점심 교체" })).toBeOnTheScreen();
    expect(
      within(sheet).getByText("화 12.1 · 지금 메뉴: 오징어볶음 + 밥"),
    ).toBeOnTheScreen();
    expect(
      within(sheet).getByText(
        "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 지키는 메뉴만 나옵니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^소고기 안심 \+ 밥,/ }),
    );

    await waitFor(() => expect(screen.queryByTestId("swap-sheet")).toBeNull());
    expect(server.calls).toContain("PUT /api/meals/2026-12-01/lunch/recipe");
    await within(screen.getByTestId("meal-lunch")).findByText(
      "소고기 안심 + 밥",
    );
    expect(dayCell("화 1").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("1번 (v1 F-04 3번): 간식이 함께 바뀌는 후보는 줄에 표시되고, 고르면 간식 칸 안에 알림, 진동 warning", async () => {
    useServer("2026-12-02");
    weekWithCandidates();
    await openApp();
    const sheet = await openSwap("화 1", "점심");
    expect(
      within(sheet).getByText("간식도 함께 바뀜 → 셰이크 2스쿱 + 사과"),
    ).toBeOnTheScreen();

    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^소고기 등심 \+ 밥,/ }),
    );

    await screen.findByText(
      "점심을 바꾸면서 간식도 바뀌었습니다: 셰이크 2스쿱 + 바나나 → 셰이크 2스쿱 + 사과",
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );

    // 요일을 바꾸면 사라진다
    await fireEvent.press(dayCell("수 2"));
    expect(screen.queryByText(/간식도 바뀌었습니다/)).toBeNull();
  });

  it("1번 (v1 F-04 4번): 후보가 0개면 후보 없음 문구와 닫기, 기존 메뉴 그대로", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "draft" };
    await openApp();
    const sheet = await openSwap("월 30", "점심");

    expect(
      within(sheet).getByText("바꿀 수 있는 메뉴가 없습니다"),
    ).toBeOnTheScreen();
    // 위쪽 머리의 닫기와 후보 없음 자리의 닫기 두 개가 있다 (2.8). 아래의 보조 버튼(스크롤 안)을 누른다
    expect(screen.getAllByRole("button", { name: "닫기" })).toHaveLength(2);
    const closeButtons = within(sheet).getAllByRole("button", { name: "닫기" });
    await fireEvent.press(closeButtons[0]);
    await waitFor(() => expect(screen.queryByTestId("swap-sheet")).toBeNull());
    expect(
      within(screen.getByTestId("meal-lunch")).getByText("소고기 안심 + 밥"),
    ).toBeOnTheScreen();
  });

  it("1번 (v1 F-04 5번): 치팅 칸에는 … 단추가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: { 6: { lunch: "cheat" } },
    };
    await openApp();

    await fireEvent.press(dayCell("일 6"));

    expect(screen.queryByRole("button", { name: "점심 바꾸기" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "저녁 바꾸기" }),
    ).toBeOnTheScreen();
  });

  it("1번 (v1 F-04 6번): 기준 벗어남인 날은 충족 후보가 먼저, 판정 줄이 붙고, 전부 벗어남이면 안내 상자", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        1: {
          verdict: { status: "missed", reasons: ["protein_low"] },
          candidates: {
            lunch: [
              {
                name: "제육볶음 + 밥",
                kcal: 700,
                proteinG: 45,
                staysMissed: true,
              },
              { name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
            ],
          },
        },
        3: {
          verdict: { status: "missed", reasons: ["protein_low"] },
          candidates: {
            lunch: [
              {
                name: "제육볶음 + 밥",
                kcal: 700,
                proteinG: 45,
                staysMissed: true,
              },
            ],
          },
        },
      },
    };
    await openApp();

    const sheet = await openSwap("화 1", "점심");
    const rows = within(sheet)
      .getAllByRole("button")
      .filter((row) => row.props.testID?.startsWith("swap-candidate-"));
    expect(rows[0]).toHaveProp(
      "accessibilityLabel",
      "소고기 안심 + 밥, 650 kcal, 단백질 53 g, 넣으면 기준 충족",
    );
    expect(rows[1]).toHaveProp(
      "accessibilityLabel",
      "제육볶음 + 밥, 700 kcal, 단백질 45 g, 넣어도 기준 벗어남",
    );
    expect(within(sheet).getByText("✓ 넣으면 기준 충족")).toBeOnTheScreen();
    expect(within(sheet).getByText("! 넣어도 기준 벗어남")).toBeOnTheScreen();
    expect(
      within(sheet).queryByText(
        /어떤 메뉴로 바꿔도 하루 기준을 맞출 수 없습니다/,
      ),
    ).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() => expect(screen.queryByTestId("swap-sheet")).toBeNull());
    const second = await openSwap("목 3", "점심");
    expect(
      within(second).getByText(
        "이 날은 어떤 메뉴로 바꿔도 하루 기준을 맞출 수 없습니다. 지금보다 기준에서 멀어지지 않는 메뉴만 나옵니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("저장이 실패하면 시트가 열린 채 저장 실패 문구, 기존 메뉴 그대로. 거절 not_a_candidate는 2.9 문구", async () => {
    useServer("2026-12-02");
    weekWithCandidates();
    await openApp();
    const sheet = await openSwap("화 1", "점심");
    server.failWrites = true;

    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^소고기 안심 \+ 밥,/ }),
    );

    await within(sheet).findByText(
      "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    );
    expect(screen.getByTestId("swap-sheet")).toBeOnTheScreen();

    server.failWrites = false;
    server.refuseWith = "not_a_candidate";
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^소고기 안심 \+ 밥,/ }),
    );
    await within(sheet).findByText(
      "이 메뉴로는 바꿀 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
    );
    await act(async () => router.back());
    expect(
      within(screen.getByTestId("meal-lunch")).getByText("오징어볶음 + 밥"),
    ).toBeOnTheScreen();
  });
});

describe("design-v2 2.10 이미 받은 적 있는 주로 넘길 때", () => {
  it("뼈대 없이 바로 보이고, 뒤에서 다시 읽다 실패하면 알림 줄이 나온다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 식단 없음");
    server.failPlan = true;

    await fireEvent.press(screen.getByRole("button", { name: "이전 주" }));

    expect(screen.getByText("소고기 안심 + 밥")).toBeOnTheScreen();
    await screen.findByText(
      "새로 불러오지 못했습니다. 지금 보이는 내용은 마지막으로 불러온 것입니다.",
    );
  });
});

describe("F2-06 외식/스킵", () => {
  async function openMenuAndPick(slotLabel: string, index: number) {
    pickFromActionSheet(index);
    await fireEvent.press(
      screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
    );
  }

  it("2번: 레시피 칸의 … 메뉴에 외식과 스킵이 있다 (오늘 저녁이라 그 아래 먹은 뒤 평가 구획도, F2-18)", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    await fireEvent.press(screen.getByRole("button", { name: "저녁 바꾸기" }));

    expect(showOptionsSheetMock).toHaveBeenCalledWith(
      [
        "교체",
        "외식으로 표시",
        "스킵으로 표시",
        "레시피 보기",
        "또 먹을래",
        "별로",
      ],
      expect.any(Function),
    );
  });

  it("1번 (v1 F-05 1번): 수요일 저녁을 외식으로 표시하면 외식 모양이 되고 그 날은 판정 제외, 진동 light", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    await openMenuAndPick("저녁", 1);

    expect(server.calls).toContain("PUT /api/meals/2026-12-02/dinner/out");
    await within(screen.getByTestId("meal-dinner")).findByText("외식");
    expect(
      within(screen.getByTestId("meal-dinner")).getByText("장보기에서 빠짐"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("– 판정 제외 · 치팅·외식·스킵이 있는 날"),
    ).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
  });

  it("1번 (v1 F-05 3번): 스킵은 외식과 다른 글자로 보인다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();

    await openMenuAndPick("점심", 2);

    await within(screen.getByTestId("meal-lunch")).findByText("스킵");
    expect(
      within(screen.getByTestId("meal-lunch")).queryByText("외식"),
    ).toBeNull();
  });

  it("1번 (v1 F-05 4번): 해제하면 메뉴가 다시 들어가고 완료 알림. 넣을 메뉴가 없으면 문구와 함께 외식으로 남는다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 2: { dinner: "eat_out" } },
    };
    await openApp();

    // 넣을 메뉴가 없음
    await openMenuAndPick("저녁", 0);
    await screen.findByText(
      "넣을 수 있는 메뉴가 없어 해제하지 못했습니다. 앞뒤 날이나 같은 날 다른 끼니의 메뉴를 교체한 뒤 다시 시도해 주세요.",
    );
    expect(
      within(screen.getByTestId("meal-dinner")).getByText("외식"),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    // 넣을 메뉴가 있음
    server.releaseWith = { name: "대구 구이 + 밥", kcal: 625, proteinG: 58 };
    expect(showOptionsSheetMock).toHaveBeenLastCalledWith(
      ["외식 해제"],
      expect.any(Function),
    );
    await openMenuAndPick("저녁", 0);
    await screen.findByText("메뉴를 다시 넣었습니다: 대구 구이 + 밥");
    expect(server.calls).toContain("DELETE /api/meals/2026-12-02/dinner/out");
    expect(
      within(screen.getByTestId("meal-dinner")).getByText("대구 구이 + 밥"),
    ).toBeOnTheScreen();
  });

  it("1번 (v1 F-05 6번): 해제한 뒤 그 날이 기준 벗어남이면 알림 문구가 바뀌고, 간식이 바뀌면 간식 칸에도 알림, 진동 warning", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 2: { dinner: "skip" } },
    };
    server.releaseWith = {
      name: "연어 구이 + 밥",
      kcal: 680,
      proteinG: 45,
      missed: true,
      snackTo: "셰이크 2스쿱 + 사과",
    };
    await openApp();

    await openMenuAndPick("저녁", 0);

    await screen.findByText(
      "메뉴를 다시 넣었습니다: 연어 구이 + 밥. 이 날은 하루 기준을 맞추지 못했습니다.",
    );
    expect(
      screen.getByText(
        "저녁 스킵을 해제하면서 간식도 바뀌었습니다: 셰이크 2스쿱 + 바나나 → 셰이크 2스쿱 + 사과",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("! 단백질 부족")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });

  it("1번 (v1 F-05 5번): 치팅 칸에는 외식/스킵 단추가 없다", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: { 6: { lunch: "cheat" } },
    };
    await openApp();
    await fireEvent.press(dayCell("일 6"));

    expect(screen.queryByRole("button", { name: "점심 바꾸기" })).toBeNull();
  });

  it("표시가 예상 못 한 오류로 실패하면 칸은 그대로이고 그 칸 안에 저장 실패 문구", async () => {
    useServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await openApp();
    server.failWrites = true;

    await openMenuAndPick("저녁", 1);

    await within(screen.getByTestId("meal-dinner")).findByText(
      "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    );
    expect(
      within(screen.getByTestId("meal-dinner")).getByText(
        "돼지 목살 구이 + 밥",
      ),
    ).toBeOnTheScreen();
  });
});
