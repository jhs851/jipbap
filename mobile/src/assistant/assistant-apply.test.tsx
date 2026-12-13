import * as Haptics from "expo-haptics";
import {
  fireEvent,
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
import { writeAssistantDraft } from "./assistant-draft";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
} from "./testing/assistant-fake";
import { openSheet, openUnlockedApp, sendText } from "./testing/open-assistant";
import {
  cell,
  DINNER_PARTY_PROPOSAL,
  line,
  proposalOf,
  REGENERATE_REST,
  SAT_LUNCH_OUT,
  WED_DINNER_CHOOSE,
  WEEK,
  weekChange,
} from "./testing/proposal-fixtures";
import { resetSecureStore } from "./testing/secure-store-mock";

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
  nativeAvailability: { symbols: false, expoUi: false, secureStore: true },
}));
jest.mock("../navigation/app-tabs", () =>
  jest.requireActual("./testing/app-tabs-with-bar"),
);
jest.mock("expo-secure-store", () =>
  jest.requireActual("./testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

const SENTENCE = "수요일 저녁 회식, 토요일 점심 외식";
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  installFakeServer(server);
  fake = createAssistantFake();
  fake.proposal = DINNER_PARTY_PROPOSAL;
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

const lines = () => screen.getAllByTestId("assistant-line");

async function proposalOnWeek(path = "/") {
  const app = await openUnlockedApp(WEEK, "2026-12-08", path);
  await openSheet();
  await sendText(SENTENCE);
  await screen.findByText("이렇게 바꿀까요?");
  return app;
}

async function chooseEatOutOnWednesday() {
  await fireEvent.press(
    within(lines()[0]).getByRole("button", { name: "외식" }),
  );
}

async function apply(count: number) {
  await fireEvent.press(
    screen.getByRole("button", { name: `적용 (${count})` }),
  );
}

const sentTypes = () =>
  fake.applyBodies.at(-1)?.lines.map((applyLine) => applyLine.action.type);

describe("F2-25 1번 적용하면 식단 화면에 바뀐 식단이 보인다", () => {
  it("고른 외식으로 세 줄을 보내고, 시트가 닫히고, 수요일이 골라진 식단에 완료 알림과 진동", async () => {
    fake.regenerated = { "2026-12-08": { lunch: "소고기 안심 + 밥" } };
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await apply(3);

    expect(fake.applyBodies).toHaveLength(1);
    expect(fake.applyBodies[0]?.lines).toEqual([
      {
        action: {
          type: "mark_meal_out",
          date: "2026-12-09",
          slot: "dinner",
          kind: "eat_out",
        },
        basis: { before: "line-1-before", after: "line-1-after" },
      },
      {
        action: {
          type: "mark_meal_out",
          date: "2026-12-12",
          slot: "lunch",
          kind: "eat_out",
        },
        basis: { before: "line-2-before", after: "line-2-after" },
      },
      {
        action: REGENERATE_REST.preview.action,
        basis: { before: "line-3-before", after: "line-3-after" },
      },
    ]);
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(
      await screen.findByText("적용했습니다. 3줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    // 바뀐 가장 이른 날(수요일)이 골라지고 서버에서 다시 읽은 칸이 보인다 (16.8)
    await waitFor(() =>
      expect(
        within(screen.getByTestId("meal-dinner")).getByText("외식"),
      ).toBeOnTheScreen(),
    );
    expect(
      screen.getByRole("button", { selected: true, name: /^수 9/ }),
    ).toBeOnTheScreen();
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("간식이 함께 바뀌는 교체를 적용하면 진동은 warning이고 간식 칸에 알림", async () => {
    const D = "2026-12-08";
    fake.proposal = proposalOf([
      line(
        "line-1",
        { type: "swap_meal", date: D, slot: "lunch", recipeId: 1 },
        [
          weekChange(WEEK, {
            cells: [
              {
                date: D,
                slot: "lunch",
                before: cell(D, "lunch", "recipe", "제육볶음 + 밥"),
                after: cell(D, "lunch", "recipe", "소고기 안심 + 밥"),
              },
              {
                date: D,
                slot: "snack",
                before: cell(D, "snack", "recipe", "셰이크 2스쿱 + 바나나"),
                after: cell(D, "snack", "recipe", "그릭 요거트"),
              },
            ],
          }),
        ],
      ),
    ]);
    await proposalOnWeek();
    expect(
      screen.getByText("간식도 바뀝니다: 셰이크 2스쿱 + 바나나 → 그릭 요거트"),
    ).toBeOnTheScreen();
    await apply(1);

    expect(
      await screen.findByText(
        "점심을 바꾸면서 간식도 바뀌었습니다: 셰이크 2스쿱 + 바나나 → 그릭 요거트",
      ),
    ).toBeOnTheScreen();
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );
  });
});

describe("F2-25 2번 줄을 빼고 적용 (Q35 A)", () => {
  it("새로 짜기 줄을 빼면 두 줄만 보낸다", async () => {
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await fireEvent.press(within(lines()[2]).getByRole("checkbox"));
    await apply(2);

    expect(sentTypes()).toEqual(["mark_meal_out", "mark_meal_out"]);
  });

  it("토요일 줄을 빼면 새로 짜기 줄도 함께 빠지고(16.5) 수요일만 보낸다", async () => {
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await fireEvent.press(within(lines()[1]).getByRole("checkbox"));

    const rest = lines()[2];
    expect(within(rest).getByRole("checkbox")).not.toBeChecked();
    expect(within(rest).getByRole("checkbox")).toBeDisabled();
    expect(
      within(rest).getByText(
        "빼 둔 줄이 있어 새로 짜기도 함께 뺐습니다. 다시 넣으려면 빼 둔 줄을 다시 넣어 주세요.",
      ),
    ).toBeOnTheScreen();
    await apply(1);

    expect(fake.applyBodies.at(-1)?.lines).toEqual([
      {
        action: {
          type: "mark_meal_out",
          date: "2026-12-09",
          slot: "dinner",
          kind: "eat_out",
        },
        basis: { before: "line-1-before", after: "line-1-after" },
      },
    ]);
  });

  it("빼 둔 줄을 다시 넣으면 새로 짜기 체크를 다시 누를 수 있다 (저절로 체크되지는 않는다)", async () => {
    await proposalOnWeek();
    await fireEvent.press(within(lines()[1]).getByRole("checkbox"));
    await fireEvent.press(within(lines()[1]).getByRole("checkbox"));

    const rest = within(lines()[2]).getByRole("checkbox");
    expect(rest).not.toBeChecked();
    expect(rest).toBeEnabled();
  });

  it("아무 줄도 넣지 않으면 적용할 수 없다", async () => {
    await proposalOnWeek();
    for (const index of [0, 1]) {
      await fireEvent.press(within(lines()[index]).getByRole("checkbox"));
    }

    expect(
      screen.getByText("적용할 줄을 하나 이상 넣어 주세요."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (0)" })).toBeDisabled();
  });
});

describe("F2-25 3번 적용 뒤 장보기·위젯은 다시 읽은 식단 기준", () => {
  it("적용하면 장보기 목록과 식단을 서버에서 다시 읽는다", async () => {
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    const before = server.calls.length;
    await apply(3);
    await screen.findByText("적용했습니다. 3줄이 바뀌었습니다.");

    const after = server.calls.slice(before);
    expect(after).toContain(`GET /api/weeks/${WEEK}/plan`);
    expect(after.some((call) => call.includes("/shopping-list"))).toBe(true);
  });

  it("집에 있음 줄만 적용하면 장보기 탭으로 가 머리말 아래에 완료 알림", async () => {
    server.weeks[WEEK] = { status: "confirmed" };
    fake.proposal = proposalOf([
      line(
        "line-1",
        {
          type: "set_shopping_check",
          weekStart: WEEK,
          ingredientId: 5,
          haveAtHome: true,
        },
        [
          weekChange(WEEK, {
            checks: [
              { ingredientId: 5, name: "계란", before: false, after: true },
            ],
          }),
        ],
      ),
    ]);
    const app = await proposalOnWeek();
    await apply(1);

    await waitFor(() => expect(app.getPathname()).toBe("/shopping"));
    expect(
      await screen.findByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
  });
});

describe("F2-25 4번 한 줄이라도 거절되면 아무것도 저장되지 않는다 (207행)", () => {
  it("목록을 만든 뒤 바뀜: 그 줄에 사유, 안내와 다시 보내기, 진동 error, 시트는 열린 채", async () => {
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 2, reason: "changed_since_proposal" }],
    };
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await apply(3);

    expect(
      await screen.findByText(
        "12.7(월) ~ 12.13(일): 목록을 만든 뒤 식단이 바뀌어 적용하지 않았습니다. 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "적용하지 않았습니다. 목록을 만든 뒤 식단이 바뀌었습니다. 같은 문장을 다시 보내 새 목록을 받아 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(server.weeks[WEEK]).toEqual({ status: "draft" });
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    await fireEvent.press(screen.getByRole("button", { name: "다시 보내기" }));
    await waitFor(() => expect(fake.proposalBodies).toHaveLength(2));
    expect(fake.proposalBodies[1]?.text).toBe(SENTENCE);
  });

  it("F3-70 7번: 한 문장 일 목록의 적용 본문에 그 문장을 보낼 때의 Idempotency-Key가 requestKey로 실린다. 다시 보내기로 받은 목록이면 다시 보내기의 키", async () => {
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 2, reason: "changed_since_proposal" }],
    };
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await apply(3);
    await waitFor(() => expect(fake.applyBodies).toHaveLength(1));
    expect(fake.applyBodies[0]?.requestKey).toBe(fake.proposalKeys[0]);
    expect(fake.applyBodies[0]?.conversationId).toBeUndefined();

    fake.applyResult = null;
    await fireEvent.press(screen.getByRole("button", { name: "다시 보내기" }));
    await waitFor(() => expect(fake.proposalBodies).toHaveLength(2));
    await chooseEatOutOnWednesday();
    await apply(3);
    await waitFor(() => expect(fake.applyBodies).toHaveLength(2));
    expect(fake.proposalKeys[1]).toBeDefined();
    expect(fake.applyBodies[1]?.requestKey).toBe(fake.proposalKeys[1]);
  });

  it("거절된 index는 보낸 줄(넣은 줄만)의 순번이라 화면의 줄로 되짚는다", async () => {
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "cheat_cell" }],
    };
    await proposalOnWeek();
    // 수요일 줄을 빼면 보낸 0번은 토요일 줄이다
    await fireEvent.press(within(lines()[0]).getByRole("checkbox"));
    await apply(1);

    expect(
      await within(lines()[1]).findByText(
        "토 12.12 점심은 치팅밀이라 바꿀 수 없습니다. 치팅 요일과 끼니는 설정에서 바꿉니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "적용하지 않았습니다. 표시한 줄을 빼고 다시 적용하거나 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F2-25 5번 적용이 예상 못 한 오류로 실패", () => {
  it("확인 화면 그대로 저장 실패 문구, 다시 누를 수 있다, 식단은 그대로", async () => {
    fake.applyResult = { status: 500 };
    await proposalOnWeek();
    await chooseEatOutOnWednesday();
    await apply(3);

    expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (3)" })).toBeEnabled();
    expect(server.weeks[WEEK]).toEqual({ status: "draft" });
  });
});

describe("F2-25 6번 확정된 주는 예외 줄만 (Q9 B)", () => {
  it("새로 짜기 줄이 없는 목록을 적용하면 그 칸들만 보낸다", async () => {
    server.weeks[WEEK] = { status: "confirmed" };
    fake.proposal = proposalOf([
      {
        ...WED_DINNER_CHOOSE,
        notices: [],
        preview: {
          ...WED_DINNER_CHOOSE.preview,
          action: {
            type: "mark_meal_out",
            date: "2026-12-09",
            slot: "dinner",
            kind: "eat_out",
          },
        },
      },
    ]);
    await proposalOnWeek();
    expect(screen.queryByText("나머지를 새로 짭니다")).toBeNull();
    await apply(1);

    expect(sentTypes()).toEqual(["mark_meal_out"]);
    expect(
      await screen.findByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
  });
});

describe("16.8 기억해 두기만 적용하면", () => {
  it("다음 주 식단 탭(월요일)으로 가고 기억해 두었습니다 알림", async () => {
    server.weeks[WEEK] = null;
    fake.proposal = proposalOf([
      line(
        "line-1",
        {
          type: "remember_meal_out",
          date: "2026-12-11",
          slot: "lunch",
          kind: "eat_out",
        },
        [],
      ),
    ]);
    await proposalOnWeek();
    await apply(1);

    expect(
      await screen.findByText(
        "기억해 두었습니다. 다음 주 식단을 만들 때 표시합니다.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("16.8 적용 중", () => {
  it("SAT_LUNCH_OUT 하나를 적용하는 동안 다시 누를 수 없고 두 번 보내지 않는다", async () => {
    fake.proposal = proposalOf([SAT_LUNCH_OUT]);
    await proposalOnWeek();
    const button = screen.getByRole("button", { name: "적용 (1)" });
    await fireEvent.press(button);
    await fireEvent.press(button);

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.applyBodies).toHaveLength(1);
  });
});
