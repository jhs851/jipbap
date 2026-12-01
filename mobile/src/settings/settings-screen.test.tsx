import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { AccessibilityInfo, StyleSheet } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
import { exampleStapleRows } from "./testing/settings-fixtures";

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

jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

const APP_DIR = "./src/app";
const KCAL_RANGE = "칼로리는 1,000~5,000 kcal 사이로 입력해 주세요.";
const PROTEIN_RANGE = "단백질은 30~400 g 사이로 입력해 주세요.";
let server: FakeServer;

function useServer() {
  server = createFakeServer("2026-12-02");
  server.stapleRows = exampleStapleRows();
  installFakeServer(server);
}

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

async function openSettings() {
  await renderRouter(APP_DIR, { initialUrl: "/settings" });
  await screen.findByLabelText("칼로리");
}

const kcal = () => screen.getByLabelText("칼로리");
const protein = () => screen.getByLabelText("단백질");
const save = () =>
  fireEvent.press(screen.getByRole("button", { name: "저장" }));

async function saveKcal(value: string) {
  await fireEvent.changeText(kcal(), value);
  await save();
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-12 1번 (v1 F-10)", () => {
  it("1번: 칼로리 1800과 단백질 165가 보인다. 2000으로 바꿔 저장하면 다시 열어도 2000", async () => {
    useServer();
    await openSettings();
    expect(kcal()).toHaveDisplayValue("1800");
    expect(protein()).toHaveDisplayValue("165");

    await saveKcal("2000");

    await screen.findByText("저장했습니다.");
    expect(server.savedSettingsBodies).toEqual([
      {
        dailyKcal: "2000",
        dailyProteinG: "165",
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
    ]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );

    // 다시 열기 = 다른 탭에 다녀오면 서버에서 다시 읽는다 (서버 값이 2000)
    expect(server.settings.dailyKcal).toBe(2000);
    const reads = () =>
      server.calls.filter((call) => call === "GET /api/settings").length;
    const before = reads();
    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    expect(kcal()).toHaveDisplayValue("2000");
  });

  it.each([
    ["칼로리", "0", KCAL_RANGE],
    ["칼로리", "999", KCAL_RANGE],
    ["칼로리", "5001", KCAL_RANGE],
    ["칼로리", "1800.5", "칼로리는 숫자만 입력해 주세요."],
    ["칼로리", "", "칼로리를 입력해 주세요."],
    ["단백질", "29", PROTEIN_RANGE],
    ["단백질", "401", PROTEIN_RANGE],
  ])(
    "2번: %s %s은 저장되지 않고 그 칸 아래에 문구, 단추 아래에 실패 알림",
    async (label, value, message) => {
      useServer();
      await openSettings();

      await fireEvent.changeText(screen.getByLabelText(label), value);
      await save();

      await screen.findByText(message);
      expect(screen.getByText("입력을 확인해 주세요.")).toBeOnTheScreen();
      expect(screen.getByLabelText(label)).toHaveDisplayValue(value);
      expect(server.settings.dailyKcal).toBe(1800);
      expect(server.settings.dailyProteinG).toBe(165);
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Error,
      );
    },
  );

  it.each([
    ["칼로리", "1000", "dailyKcal", 1000],
    ["칼로리", "5000", "dailyKcal", 5000],
    ["단백질", "30", "dailyProteinG", 30],
    ["단백질", "400", "dailyProteinG", 400],
  ] as const)(
    "2번: 경계 %s %s는 저장된다",
    async (label, value, field, saved) => {
      useServer();
      await openSettings();

      await fireEvent.changeText(screen.getByLabelText(label), value);
      await save();

      await screen.findByText("저장했습니다.");
      expect(server.settings[field]).toBe(saved);
    },
  );

  it("2번: 고쳐 다시 저장하면 오류 문구가 사라지고 저장된다", async () => {
    useServer();
    await openSettings();
    await saveKcal("999");
    await screen.findByText(KCAL_RANGE);

    await saveKcal("1000");

    await screen.findByText("저장했습니다.");
    expect(screen.queryByText(KCAL_RANGE)).toBeNull();
    expect(screen.queryByText("입력을 확인해 주세요.")).toBeNull();
  });

  it("3번: 치팅 끼니는 점심·저녁만 있고, 토요일 저녁으로 바꿔 저장하면 그 값이 저장된다", async () => {
    useServer();
    await openSettings();
    expect(screen.getByRole("button", { name: "점심" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "저녁" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "간식" })).toBeNull();

    pickNext("토요일");
    await fireEvent.press(
      screen.getByRole("button", { name: "치팅밀 요일, 일요일" }),
    );
    const sheetLabels = showOptionsSheetMock.mock.calls[0]?.[0];
    expect(sheetLabels).toEqual([
      "월요일",
      "화요일",
      "수요일",
      "목요일",
      "금요일",
      "토요일",
      "일요일",
    ]);
    await fireEvent.press(screen.getByRole("button", { name: "저녁" }));
    // 바꾸기만 해서는 저장되지 않는다 (5.3)
    expect(server.savedSettingsBodies).toEqual([]);

    await save();

    await screen.findByText("저장했습니다.");
    expect(server.settings.cheatWeekday).toBe("sat");
    expect(server.settings.cheatSlot).toBe("dinner");
    expect(
      screen.getByRole("button", { name: "치팅밀 요일, 토요일" }),
    ).toBeOnTheScreen();
  });

  it("4번: 양파를 상시 재고에 추가하면 바로 저장되고 품목 칸에 나온다. 해제하면 사라진다", async () => {
    useServer();
    await openSettings();
    const add = () => screen.getByRole("button", { name: "추가" });
    expect(add()).toBeDisabled();

    pickNext("양파");
    await fireEvent.press(
      screen.getByRole("button", {
        name: "추가할 품목, 품목 고르기",
      }),
    );
    expect(showOptionsSheetMock.mock.calls[0]?.[0]).toEqual([
      "계란",
      "두부",
      "양파",
    ]);
    expect(add()).toBeEnabled();
    await fireEvent.press(add());

    await screen.findByRole("button", { name: "양파 상시 재고 해제" });
    expect(server.calls).toContain("PUT /api/staples/7");
    expect(server.stapleRows.find((row) => row.id === 7)?.isStaple).toBe(true);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light,
    );
    // 선택은 처음으로 돌아간다
    expect(
      screen.getByRole("button", {
        name: "추가할 품목, 품목 고르기",
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "양파 상시 재고 해제" }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "양파 상시 재고 해제" }),
      ).toBeNull(),
    );
    expect(server.stapleRows.find((row) => row.id === 7)?.isStaple).toBe(false);
  });

  it("5번: 다음 생성부터 반영 안내 문구가 보인다", async () => {
    useServer();
    await openSettings();
    expect(
      screen.getByText(
        "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 다음에 새로 짤 때부터 반영됩니다. 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시 판정됩니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("6번: 분량이 없는 5개는 해제 불가, 단백질 파우더는 해제할 수 있다", async () => {
    useServer();
    await openSettings();
    for (const name of [
      "김치",
      "다진마늘",
      "고추장",
      "올리브유",
      "소금·후추",
    ]) {
      expect(screen.getByLabelText(`${name}, 해제 불가`)).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: `${name} 상시 재고 해제` }),
      ).toBeNull();
    }

    await fireEvent.press(
      screen.getByRole("button", { name: "단백질 파우더 상시 재고 해제" }),
    );

    await waitFor(() => expect(screen.queryByText("단백질 파우더")).toBeNull());
    expect(server.calls).toContain("PUT /api/staples/6");
  });
});

describe("F2-12 저장 규칙 (docs/design-v2.md 5.3, 5.4, 13.7)", () => {
  it("바뀐 것이 없으면 요청 없이 완료. 다시 고치기 시작하면 완료 알림이 사라진다", async () => {
    useServer();
    await openSettings();

    await save();

    await screen.findByText("저장했습니다.");
    expect(server.savedSettingsBodies).toEqual([]);
    await fireEvent.changeText(kcal(), "1900");
    expect(screen.queryByText("저장했습니다.")).toBeNull();
  });

  it("예상 못 한 오류면 단추 아래에 공통 문구, 칸 아래에는 없음. 입력값은 그대로", async () => {
    useServer();
    await openSettings();
    server.failWrites = true;

    await saveKcal("2100");

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(kcal()).toHaveDisplayValue("2100");
    expect(screen.queryByText(KCAL_RANGE)).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("저장 중에는 저장 단추가 처리 중이고 누를 수 없다", async () => {
    useServer();
    await openSettings();
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.changeText(kcal(), "2000");
    await save();

    const busy = screen.getByRole("button", { name: "저장 중…" });
    expect(busy).toBeDisabled();
    server.hold = null;
    await act(async () => release());
    await screen.findByText("저장했습니다.");
  });

  it("다른 탭에 다녀오면 저장하지 않은 입력·오류 문구·알림이 저장된 값으로 돌아간다", async () => {
    useServer();
    await openSettings();
    await saveKcal("999");
    await screen.findByText(KCAL_RANGE);

    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));

    await waitFor(() => expect(kcal()).toHaveDisplayValue("1800"));
    expect(screen.queryByText(KCAL_RANGE)).toBeNull();
    expect(screen.queryByText("입력을 확인해 주세요.")).toBeNull();
  });

  it("다시 나타나면 서버 값을 다시 읽는다", async () => {
    useServer();
    await openSettings();
    server.settings = { ...server.settings, dailyKcal: 2200 };

    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));

    await waitFor(() => expect(kcal()).toHaveDisplayValue("2200"));
  });

  it("해제할 수 없게 된 품목을 해제하면 그 칸 아래에 거절 문구, 칸은 그대로", async () => {
    useServer();
    await openSettings();
    // 화면을 연 뒤 서버에서 단백질 파우더의 단위가 없어졌다
    server.stapleRows = server.stapleRows.map((row) =>
      row.id === 6 ? { ...row, unit: null } : row,
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "단백질 파우더 상시 재고 해제" }),
    );

    await screen.findByText("분량을 정하지 않는 품목은 해제할 수 없습니다.");
    expect(
      screen.getByRole("button", { name: "단백질 파우더 상시 재고 해제" }),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("추가나 해제가 진행되는 동안 이 묶음의 추가와 모든 해제를 누를 수 없다. 처리 중 글자", async () => {
    useServer();
    await openSettings();
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });

    await fireEvent.press(
      screen.getByRole("button", { name: "단백질 파우더 상시 재고 해제" }),
    );

    expect(await screen.findByText("해제 중…")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "단백질 파우더 상시 재고 해제" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
    // 위쪽 저장 단추와는 서로 잠그지 않는다
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
    server.hold = null;
    await act(async () => release());
  });
});

describe("F2-12 2번 로딩과 오류", () => {
  it("로딩 중: 큰 제목·머리말·꼬리말·안내 상자는 보이고 칸 자리는 뼈대, 저장 단추는 없다", async () => {
    useServer();
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });
    await renderRouter(APP_DIR, { initialUrl: "/settings" });

    expect(screen.getByTestId("settings-skeleton")).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "하루 영양 기준" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "치팅밀" })).toBeOnTheScreen();
    expect(
      screen.getByRole("header", { name: "상시 재고 품목" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/다음에 새로 짤 때부터 반영됩니다/),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
    server.hold = null;
    await act(async () => release());
    await screen.findByLabelText("칼로리");
  });

  it("읽기에 실패하면 오류 화면, 다시 시도로 불러온다", async () => {
    useServer();
    server.failSettings = true;
    await renderRouter(APP_DIR, { initialUrl: "/settings" });

    await screen.findByText("화면을 불러오지 못했습니다");
    server.failSettings = false;
    await fireEvent.press(
      screen.getAllByRole("button", { name: "다시 시도" })[0],
    );
    await screen.findByLabelText("칼로리");
  });
});

describe("F2-12 공통 조건: 빠르게 두 번 누름", () => {
  it("저장을 빠르게 두 번 누르면 한 번만 저장한다", async () => {
    useServer();
    await openSettings();
    await fireEvent.changeText(kcal(), "2000");

    await save();
    await save();

    await screen.findByText("저장했습니다.");
    expect(server.savedSettingsBodies).toHaveLength(1);
  });

  it("해제를 빠르게 두 번 누르면 한 번만 보낸다", async () => {
    useServer();
    await openSettings();
    let respond = () => {};
    server.hold = new Promise((resolve) => {
      respond = resolve;
    });
    const release = screen.getByRole("button", {
      name: "단백질 파우더 상시 재고 해제",
    });

    await fireEvent.press(release);
    await fireEvent.press(release);
    server.hold = null;
    await act(async () => respond());

    await waitFor(() => expect(screen.queryByText("단백질 파우더")).toBeNull());
    expect(
      server.calls.filter((call) => call === "PUT /api/staples/6"),
    ).toHaveLength(1);
  });
});

describe("F2-20 4번 탄수화물·지방 참고값 (design-v2 13.5, 13.7)", () => {
  const carb = () => screen.getByLabelText("탄수화물");

  it("150·50이 보이고, 140으로 저장하면 그 묶음의 API만 부른다. 다시 나타나도 140", async () => {
    useServer();
    await openSettings();
    expect(carb()).toHaveDisplayValue("150");
    expect(screen.getByLabelText("지방")).toHaveDisplayValue("50");
    expect(
      screen.getByText(
        "식단 화면에 참고로 보입니다. 기준 충족 판정과 식단 짜기에는 쓰지 않습니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.changeText(carb(), "140");
    await save();

    await screen.findByText("저장했습니다.");
    expect(server.savedCarbFatBodies).toEqual([
      { dailyCarbG: "140", dailyFatG: "50" },
    ]);
    expect(server.savedSettingsBodies).toEqual([]);
    expect(server.settings.dailyCarbG).toBe(140);

    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));
    await waitFor(() => expect(carb()).toHaveDisplayValue("140"));
  });

  it.each([
    ["29", "탄수화물 참고값은 30~800 g 사이로 입력해 주세요."],
    ["801", "탄수화물 참고값은 30~800 g 사이로 입력해 주세요."],
    ["", "탄수화물 참고값을 입력해 주세요."],
  ])("탄수화물 %s는 거절되고 칸 아래 문구", async (value, message) => {
    useServer();
    await openSettings();
    await fireEvent.changeText(carb(), value);
    await save();

    await screen.findByText(message);
    expect(screen.getByText("입력을 확인해 주세요.")).toBeOnTheScreen();
    expect(server.settings.dailyCarbG).toBe(150);
  });

  it.each([
    ["30", 30],
    ["800", 800],
  ])("경계 탄수화물 %s는 저장된다", async (value, saved) => {
    useServer();
    await openSettings();
    await fireEvent.changeText(carb(), value);
    await save();

    await screen.findByText("저장했습니다.");
    expect(server.settings.dailyCarbG).toBe(saved);
  });

  it("두 묶음을 함께 저장하는데 하나만 성공하면: 성공한 칼로리는 저장한 값이 되고, 다시 누르면 남은 묶음만 보낸다", async () => {
    useServer();
    await openSettings();
    server.failCarbFatWrite = true;
    await fireEvent.changeText(kcal(), "2000");
    await fireEvent.changeText(carb(), "140");

    await save();

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(server.settings.dailyKcal).toBe(2000);
    expect(carb()).toHaveDisplayValue("140");

    server.failCarbFatWrite = false;
    await save();

    await screen.findByText("저장했습니다.");
    expect(server.savedSettingsBodies).toHaveLength(1);
    expect(server.savedCarbFatBodies).toHaveLength(2);
    expect(server.settings.dailyCarbG).toBe(140);
  });

  it("거절과 예상 못 한 오류가 함께면 거절 문구(입력을 확인해 주세요)가 단추 아래에 나온다", async () => {
    useServer();
    await openSettings();
    server.failCarbFatWrite = true;
    await fireEvent.changeText(kcal(), "999");
    await fireEvent.changeText(carb(), "140");

    await save();

    await screen.findByText("입력을 확인해 주세요.");
    expect(screen.getByText(KCAL_RANGE)).toBeOnTheScreen();
  });
});

describe("design-v2 5.3 입력 거절 때 맨 위 오류 칸으로", () => {
  it("VoiceOver 포커스가 맨 위 오류 칸의 문구로 간다", async () => {
    const focusSpy = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    useServer();
    await openSettings();
    await fireEvent.changeText(kcal(), "999");
    await fireEvent.changeText(protein(), "29");

    await save();

    await screen.findByText(KCAL_RANGE);
    expect(focusSpy).toHaveBeenCalledWith(expect.anything(), "focus");
    expect(focusSpy).toHaveBeenCalledTimes(1);
    focusSpy.mockRestore();
  });
});

describe("F2-21 싫어하는 재료 (design-v2 13.6, 13.8)", () => {
  const SEED =
    "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)";
  const disliked = () => screen.getByLabelText("싫어하는 재료");

  it("1번: 시드 문장이 보이고 꼬리말이 있다. 비워도 저장된다", async () => {
    useServer();
    server.settings = { ...server.settings, dislikedIngredients: SEED };
    await openSettings();
    expect(disliked()).toHaveDisplayValue(SEED);
    expect(
      screen.getByText(/일요일 자동 초안은 이 문장에 걸리는 레시피를 빼고/),
    ).toBeOnTheScreen();

    await fireEvent.changeText(disliked(), "");
    await save();

    await screen.findByText("저장했습니다.");
    expect(server.savedDislikedBodies).toEqual([{ text: "" }]);
    expect(server.settings.dislikedIngredients).toBe("");
  });

  it("4번: 500자는 저장되고 501자는 칸 아래 문구와 함께 입력이 남는다", async () => {
    useServer();
    await openSettings();
    const ok = "가".repeat(500);
    await fireEvent.changeText(disliked(), ok);
    await save();
    await screen.findByText("저장했습니다.");
    expect(server.settings.dislikedIngredients).toBe(ok);

    const tooLong = "나".repeat(501);
    await fireEvent.changeText(disliked(), tooLong);
    await save();

    await screen.findByText("500자까지 입력할 수 있습니다.");
    expect(screen.getByText("입력을 확인해 주세요.")).toBeOnTheScreen();
    expect(disliked()).toHaveDisplayValue(tooLong);
    expect(server.settings.dislikedIngredients).toBe(ok);
  });
});

describe("F2-40 평가 요청 알림 시각 (design-v2 11.5)", () => {
  const lunchTime = () =>
    screen.getByRole("button", { name: /^점심 평가 요청 시각, / });

  it("스위치는 줄 가운데에 선다 (iOS Switch 기본 alignSelf flex-start를 덮는다, 심바 실기기 2026-12-01)", async () => {
    useServer();
    await openSettings();
    for (const slot of ["lunch", "dinner"]) {
      expect(
        StyleSheet.flatten(
          screen.getByTestId(`settings-reminder-${slot}`).props.style,
        ),
      ).toMatchObject({ alignSelf: "center" });
    }
  });

  it("1번: 처음에는 점심 켜짐 오후 2:00, 저녁 켜짐 오후 9:00", async () => {
    useServer();
    await openSettings();
    expect(screen.getByTestId("settings-reminder-lunch").props.value).toBe(
      true,
    );
    expect(screen.getByTestId("settings-reminder-dinner").props.value).toBe(
      true,
    );
    expect(lunchTime().props.accessibilityLabel).toBe(
      "점심 평가 요청 시각, 오후 2:00",
    );
    expect(
      screen.getByRole("button", { name: "저녁 평가 요청 시각, 오후 9:00" }),
    ).toBeOnTheScreen();
  });

  it("5번: 점심은 11:00~16:00 30분 간격 11개, 저녁은 18:00~23:30 12개만 고를 수 있다", async () => {
    useServer();
    await openSettings();
    pickNext("오후 1:00");
    await fireEvent.press(lunchTime());
    const lunchOptions = showOptionsSheetMock.mock.calls[0]?.[0];
    expect(lunchOptions).toHaveLength(11);
    expect(lunchOptions?.[0]).toBe("오전 11:00");
    expect(lunchOptions?.at(-1)).toBe("오후 4:00");

    pickNext("오후 9:00");
    await fireEvent.press(
      screen.getByRole("button", { name: /^저녁 평가 요청 시각, / }),
    );
    const dinnerOptions = showOptionsSheetMock.mock.calls[1]?.[0];
    expect(dinnerOptions).toHaveLength(12);
    expect(dinnerOptions?.[0]).toBe("오후 6:00");
    expect(dinnerOptions?.at(-1)).toBe("오후 11:30");
  });

  it("2번: 점심을 13:00으로, 저녁을 끄면 바로 저장되고(저장 단추와 상관없이) 다시 열어도 남는다. 끈 저녁의 시각도 남는다", async () => {
    useServer();
    await openSettings();
    pickNext("오후 1:00");
    await fireEvent.press(lunchTime());
    await waitFor(() =>
      expect(server.settings.ratingReminders.lunch.time).toBe("13:00"),
    );

    await fireEvent(
      screen.getByTestId("settings-reminder-dinner"),
      "valueChange",
      false,
    );
    await waitFor(() =>
      expect(server.settings.ratingReminders.dinner.enabled).toBe(false),
    );
    expect(server.settings.ratingReminders.dinner.time).toBe("21:00");
    expect(
      screen.queryByRole("button", { name: /^저녁 평가 요청 시각/ }),
    ).toBeNull();
    expect(server.savedSettingsBodies).toEqual([]);

    await act(async () => router.navigate("/recipes"));
    await act(async () => router.navigate("/settings"));
    await waitFor(() =>
      expect(lunchTime().props.accessibilityLabel).toBe(
        "점심 평가 요청 시각, 오후 1:00",
      ),
    );
    expect(screen.getByTestId("settings-reminder-dinner").props.value).toBe(
      false,
    );
  });

  it("4번: 저장이 실패하면 값이 돌아가고 묶음 아래 저장 실패 문구, 진동 error", async () => {
    useServer();
    await openSettings();
    server.failReminderWrite = true;

    await fireEvent(
      screen.getByTestId("settings-reminder-lunch"),
      "valueChange",
      false,
    );

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(screen.getByTestId("settings-reminder-lunch").props.value).toBe(
      true,
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});
