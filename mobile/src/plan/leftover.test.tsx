import * as Haptics from "expo-haptics";
import {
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

// 내비게이션 막대 단추는 시스템이 그려 테스트 화면에 나오지 않는다 (이 테스트는 막대를 쓰지 않는다)
jest.mock("./plan-header-toolbar", () => ({ PlanHeaderToolbar: () => null }));

const APP_DIR = "./src/app";
let server: FakeServer;

/** 주 2026-11-30(월) ~ 12-06(일), 오늘 수요일 12-02. 처음 끼니는 수요일 점심 두부 김치찌개(두 끼) */
const TOFU = {
  name: "두부 김치찌개 + 밥",
  kcal: 700,
  proteinG: 50,
  twoMeals: true,
} as const;
const PORK = { name: "제육볶음 + 밥", kcal: 700, proteinG: 45 } as const;
const WED_LUNCH = { date: "2026-12-02", slot: "lunch" } as const;
const WED_DINNER = { date: "2026-12-02", slot: "dinner" } as const;

function useServer() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
}

async function openApp() {
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

function pickFromActionSheet(index: number) {
  showOptionsSheetMock.mockImplementationOnce((_labels, onPick) =>
    onPick(index),
  );
}

/** 끼니 칸 "…"를 열어 이름이 label인 항목을 고른다 */
async function pickMenu(slotLabel: string, label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: `${slotLabel} 바꾸기` }),
  );
}

/** 넣기 결과: 고른 칸을 남은 끼니 칸으로 바꾸고 처음 끼니에 그 칸을 적는다 */
function placeInto(dayIndex: number, slot: "lunch" | "dinner", status = "met") {
  server.placeLeftover = (_first, body) => {
    const week = server.weeks["2026-11-30"];
    if (week === null || week === undefined) return { ok: false };
    const { targetDate, targetSlot } = body as {
      targetDate: string;
      targetSlot: "lunch" | "dinner";
    };
    server.weeks["2026-11-30"] = {
      ...week,
      days: {
        ...week.days,
        2: {
          ...week.days?.[2],
          lunch: {
            ...TOFU,
            leftover: {
              role: "first",
              at: { date: targetDate, slot: targetSlot },
            },
          },
        },
        [dayIndex]: {
          ...week.days?.[dayIndex],
          [slot]: { ...TOFU, leftover: { role: "leftover", of: WED_LUNCH } },
        },
      },
    };
    return {
      ok: true,
      warnings: [],
      unchanged: false,
      replaced: {
        id: recipeIdOf("돼지 목살 구이 + 밥"),
        name: "돼지 목살 구이 + 밥",
        kcal: 695,
        proteinG: 58,
      },
      verdict: { status, kcal: 1700, proteinG: 150, reasons: [] },
      refills: [],
    };
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-17 1번 처음 끼니 칸과 남은 끼니 넣기", () => {
  it("처음 끼니에 넷째 줄이 있고, … → 남은 끼니 넣기 → 목요일 저녁 → 이틀 연속 경고 → 넣기면 목요일 저녁이 남은 끼니 칸", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
        5: { dinner: "eat_out" },
      },
    };
    placeInto(3, "dinner");
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[1]?.onPress?.();
      });
    await openApp();

    expect(
      screen.getByText("남은 한 끼 있음 · 아직 넣지 않음"),
    ).toBeOnTheScreen();
    await pickMenu("점심", "남은 끼니 넣기");
    expect(showOptionsSheetMock).toHaveBeenLastCalledWith(
      expect.arrayContaining(["교체", "남은 끼니 넣기", "레시피 보기"]),
      expect.any(Function),
    );

    const sheet = await screen.findByTestId("leftover-sheet");
    // 머리는 스크롤 밖 고정 영역 (design-v3 33.2-1, 38.4)
    expect(
      screen.getByRole("header", { name: "남은 끼니 넣기" }),
    ).toBeOnTheScreen();
    expect(
      within(sheet).getByText("두부 김치찌개 + 밥 · 수 12.2 점심에 만듦"),
    ).toBeOnTheScreen();
    // 처음 끼니가 있는 날(오늘)부터: 같은 날 저녁은 "같은 날", 목요일은 "이틀 연속"
    expect(within(sheet).getByText("수 12.2 · 오늘")).toBeOnTheScreen();
    expect(
      within(sheet).getByRole("button", {
        name: "수 12월 2일 저녁, 돼지 목살 구이 + 밥, 같은 날",
      }),
    ).toBeOnTheScreen();
    // 토요일 저녁 외식은 보이지만 누를 수 없다 (F3-17 2번)
    const blocked = within(sheet).getByRole("button", {
      name: "토 12월 5일 저녁, 외식, 넣을 수 없음",
    });
    expect(blocked).toBeDisabled();
    // 점심 칸 자신과 간식은 없다
    expect(within(sheet).queryByText("수 12.2 · 오늘 점심")).toBeNull();

    await fireEvent.press(
      within(sheet).getByRole("button", {
        name: "목 12월 3일 저녁, 돼지 목살 구이 + 밥, 이틀 연속",
      }),
    );

    expect(alert).toHaveBeenCalledWith(
      "이틀 연속으로 먹게 됩니다",
      "두부 김치찌개 + 밥을 수 12.2 점심과 목 12.3 저녁에 먹습니다. 목 저녁의 돼지 목살 구이 + 밥은 빠집니다.",
      [
        { text: "취소", style: "cancel" },
        expect.objectContaining({ text: "넣기" }),
      ],
    );
    await waitFor(() =>
      expect(server.leftoverBodies).toEqual([
        { targetDate: "2026-12-03", targetSlot: "dinner" },
      ]),
    );
    expect(server.calls).toContain("PUT /api/meals/2026-12-02/lunch/leftover");

    // 넣은 날(목요일)로 가서 그 칸이 남은 끼니 칸 모양이고 완료 알림이 있다
    await screen.findByText(
      "남은 끼니를 넣었습니다. 돼지 목살 구이 + 밥은 빠졌습니다.",
    );
    expect(screen.getByText("저녁 · 남은 끼니")).toBeOnTheScreen();
    expect(
      screen.getByText("수 12.2 점심에 만든 것 · 재료는 장보기에 따로 없음"),
    ).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalled();
  });

  it("확정한 주에서 경고 없는 칸(금요일 점심)은 확인 없이 넣고, 완료 문구에 장보기 문장이 붙는다 (F3-17 2·6번)", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
      },
    };
    placeInto(4, "lunch");
    const alert = jest.spyOn(Alert, "alert");
    await openApp();

    await pickMenu("점심", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", {
        name: "금 12월 4일 점심, 소고기 안심 + 밥",
      }),
    );

    await screen.findByText(
      "남은 끼니를 넣었습니다. 돼지 목살 구이 + 밥은 빠지고 그 재료도 장보기에서 빠졌습니다.",
    );
    expect(alert).not.toHaveBeenCalled();
  });

  it("넣은 날이 기준을 벗어나면 알림(warn)과 진동 warning", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
      },
    };
    placeInto(4, "lunch", "missed");
    await openApp();

    await pickMenu("점심", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^금 12월 4일 점심/ }),
    );

    await screen.findByText(
      "남은 끼니를 넣었습니다. 돼지 목살 구이 + 밥은 빠졌습니다. 이 날은 하루 기준을 맞추지 못했습니다.",
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });
});

describe("F3-17 7번 저장 실패", () => {
  it("서버에 닿지 못하면 시트가 열린 채 실패 문구가 보이고 식단은 그대로다", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
      },
    };
    placeInto(4, "lunch");
    await openApp();

    await pickMenu("점심", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    server.failWrites = true;
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^금 12월 4일 점심/ }),
    );

    await within(sheet).findByText(
      "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    );
    expect(screen.getByTestId("leftover-sheet")).toBeOnTheScreen();
    expect(server.leftoverBodies).toEqual([]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("처음 끼니가 이미 바뀌었으면(not_two_meal) 명세의 거절 문구", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
      },
    };
    server.placeLeftover = () => ({ ok: false, reason: "not_two_meal" });
    await openApp();

    await pickMenu("점심", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^금 12월 4일 점심/ }),
    );

    await within(sheet).findByText(
      "이 메뉴는 이제 두 끼 메뉴가 아닙니다. 시트를 닫고 다시 열어 주세요.",
    );
  });
});

describe("F3-17 8번 넣을 수 있는 칸이 없을 때", () => {
  it("처음 끼니가 일요일 저녁이면 넣을 칸이 없다는 문구와 닫기", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        6: { dinner: { ...TOFU, leftover: { role: "first", at: null } } },
      },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: /^일 6, / }));

    await pickMenu("저녁", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    expect(
      within(sheet).getByText("넣을 수 있는 칸이 없습니다"),
    ).toBeOnTheScreen();
    expect(
      within(sheet).getByText(
        "남은 끼니는 같은 주에서 만든 끼니 뒤의 점심·저녁 칸에만 넣을 수 있습니다. 이 메뉴는 이번 주의 마지막 끼니라 넣을 칸이 없습니다.",
      ),
    ).toBeOnTheScreen();
    // 머리의 닫기와 칸 없음 자리의 닫기
    expect(screen.getAllByRole("button", { name: "닫기" })).toHaveLength(2);
  });

  it("뒤 칸이 모두 외식·스킵·치팅이면 그 문구", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        5: {
          dinner: { ...TOFU, leftover: { role: "first", at: null } },
        },
        6: { lunch: "cheat", dinner: "skip" },
      },
    };
    await openApp();
    await fireEvent.press(screen.getByRole("button", { name: /^토 5, / }));

    await pickMenu("저녁", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    expect(
      within(sheet).getByText(
        "이 끼니 뒤의 점심·저녁 칸이 모두 외식·스킵·치팅이라 넣을 수 없습니다.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("옮기기 (design-v3 38.4·38.5)", () => {
  it("넣은 뒤에는 … 항목이 남은 끼니 옮기기이고, 지금 칸은 누를 수 없고, 옮기면 경고창으로 확인한다", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: {
          lunch: {
            ...TOFU,
            leftover: {
              role: "first",
              at: { date: "2026-12-03", slot: "dinner" },
            },
          },
        },
        3: {
          dinner: { ...TOFU, leftover: { role: "leftover", of: WED_LUNCH } },
        },
      },
    };
    server.placeLeftover = () => ({
      ok: true,
      warnings: [],
      unchanged: false,
      replaced: { id: 1, name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
      verdict: { status: "met", kcal: 1700, proteinG: 150, reasons: [] },
      refills: [
        {
          date: "2026-12-03",
          slot: "dinner",
          recipe: { id: recipeIdOf(PORK.name), ...PORK },
          snackChange: null,
        },
      ],
    });
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[1]?.onPress?.();
      });
    await openApp();

    expect(screen.getByText("남은 한 끼 → 목 12.3 저녁")).toBeOnTheScreen();
    await pickMenu("점심", "남은 끼니 옮기기");
    const sheet = await screen.findByTestId("leftover-sheet");
    expect(
      screen.getByRole("header", { name: "남은 끼니 옮기기" }),
    ).toBeOnTheScreen();
    expect(
      within(sheet).getByRole("button", {
        name: "목 12월 3일 저녁, 두부 김치찌개 + 밥, 지금 남은 끼니",
      }),
    ).toBeDisabled();

    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^금 12월 4일 저녁/ }),
    );
    expect(alert).toHaveBeenCalledWith(
      "남은 끼니를 옮길까요?",
      "목 12.3 저녁에서 금 12.4 저녁으로 옮깁니다. 목 저녁에는 새 메뉴가 들어갑니다.",
      [
        { text: "취소", style: "cancel" },
        expect.objectContaining({ text: "옮기기" }),
      ],
    );
    // 옛 칸이 바뀐 것은 새 칸 알림 한 줄 뒤에 잇는다 (38.5)
    await screen.findByText(
      "남은 끼니를 옮겼습니다. 목 12.3 저녁에는 새 메뉴를 넣었습니다: 제육볶음 + 밥",
    );
  });
});

describe("F3-17 3·4번 두 끼 칸을 바꾸면", () => {
  it("남은 끼니 칸을 외식으로 표시하면 그 칸에 다시 넣을 수 있다는 완료 알림", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: {
          lunch: { ...TOFU, leftover: { role: "first", at: WED_DINNER } },
          dinner: { ...TOFU, leftover: { role: "leftover", of: WED_LUNCH } },
        },
      },
    };
    await openApp();

    await pickMenu("저녁", "외식으로 표시");

    await screen.findByText(
      "수 12.2 점심 메뉴의 남은 한 끼는 다시 넣을 수 있습니다.",
    );
  });

  it("처음 끼니를 외식으로 표시하면 서버가 다시 채운 남은 끼니 칸을 처음 끼니 칸 안에 알리고 진동 warning", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: {
          lunch: {
            ...TOFU,
            leftover: {
              role: "first",
              at: { date: "2026-12-03", slot: "dinner" },
            },
          },
        },
      },
    };
    server.leftoverRefill = {
      date: "2026-12-03",
      slot: "dinner",
      recipe: { id: recipeIdOf(PORK.name), ...PORK },
      snackChange: null,
    };
    await openApp();

    pickFromActionSheet(1);
    await fireEvent.press(screen.getByRole("button", { name: "점심 바꾸기" }));

    await screen.findByText(
      "남은 끼니로 넣었던 목 12.3 저녁에는 새 메뉴를 넣었습니다: 제육볶음 + 밥",
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });

  it("다시 채울 맞는 메뉴가 없으면(recipe null) 원래 메뉴를 그대로 두었다고 알린다 (38.3, 확정한 주)", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        2: {
          lunch: {
            ...TOFU,
            leftover: {
              role: "first",
              at: { date: "2026-12-03", slot: "dinner" },
            },
          },
        },
      },
    };
    server.leftoverRefill = {
      date: "2026-12-03",
      slot: "dinner",
      recipe: null,
      snackChange: null,
    };
    await openApp();

    await pickMenu("점심", "외식으로 표시");

    await screen.findByText(
      "남은 끼니로 넣었던 목 12.3 저녁은 맞는 새 메뉴가 없어 두부 김치찌개 + 밥을 그대로 두었습니다. 이제 보통 끼니라 재료가 장보기에 더해집니다.",
    );
  });
});

describe("옮기기의 옛 칸을 채우지 못했을 때 (38.5)", () => {
  it("초안이면 장보기 문장 없이 원래 메뉴를 그대로 두었다고 알린다", async () => {
    useServer();
    server.weeks["2026-11-30"] = {
      status: "draft",
      days: {
        2: {
          lunch: {
            ...TOFU,
            leftover: {
              role: "first",
              at: { date: "2026-12-03", slot: "dinner" },
            },
          },
        },
        3: {
          dinner: { ...TOFU, leftover: { role: "leftover", of: WED_LUNCH } },
        },
      },
    };
    server.placeLeftover = () => ({
      ok: true,
      warnings: [],
      unchanged: false,
      replaced: { id: 1, name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
      verdict: { status: "met", kcal: 1700, proteinG: 150, reasons: [] },
      refills: [
        { date: "2026-12-03", slot: "dinner", recipe: null, snackChange: null },
      ],
    });
    jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[1]?.onPress?.();
      });
    await openApp();
    await pickMenu("점심", "남은 끼니 옮기기");
    const sheet = await screen.findByTestId("leftover-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^목 12월 3일 점심/ }),
    );
    await screen.findByText(
      "남은 끼니를 옮겼습니다. 목 12.3 저녁은 맞는 새 메뉴가 없어 두부 김치찌개 + 밥을 그대로 두었습니다.",
    );
  });
});

describe("다른 두 끼 메뉴의 처음 끼니에 넣으면 (38.5)", () => {
  it("기준 벗어남과 그 메뉴의 남은 끼니 칸이 바뀐 것을 고른 칸 알림 한 줄에 순서대로 잇는다", async () => {
    useServer();
    const chadol = {
      name: "차돌박이 숙주볶음 + 밥",
      kcal: 700,
      proteinG: 40,
      twoMeals: true,
    } as const;
    server.weeks["2026-11-30"] = {
      status: "confirmed",
      days: {
        2: { lunch: { ...TOFU, leftover: { role: "first", at: null } } },
        4: {
          lunch: {
            ...chadol,
            leftover: {
              role: "first",
              at: { date: "2026-12-05", slot: "lunch" },
            },
          },
        },
      },
    };
    server.placeLeftover = () => ({
      ok: true,
      warnings: ["replaces_two_meal"],
      unchanged: false,
      replaced: { id: recipeIdOf(chadol.name), ...chadol },
      verdict: { status: "missed", kcal: 1300, proteinG: 120, reasons: [] },
      refills: [
        {
          date: "2026-12-05",
          slot: "lunch",
          recipe: { id: recipeIdOf(PORK.name), ...PORK },
          snackChange: null,
        },
      ],
    });
    jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        buttons?.[1]?.onPress?.();
      });
    await openApp();
    await pickMenu("점심", "남은 끼니 넣기");
    const sheet = await screen.findByTestId("leftover-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: /^금 12월 4일 점심/ }),
    );
    await screen.findByText(
      "남은 끼니를 넣었습니다. 차돌박이 숙주볶음 + 밥은 빠지고 그 재료도 장보기에서 빠졌습니다. 이 날은 하루 기준을 맞추지 못했습니다. 차돌박이 숙주볶음 + 밥의 남은 끼니였던 토 12.5 점심에는 새 메뉴를 넣었습니다: 제육볶음 + 밥",
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });
});
