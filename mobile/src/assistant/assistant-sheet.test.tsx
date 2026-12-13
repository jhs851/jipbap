import * as Haptics from "expo-haptics";
import {
  act,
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
  note,
  proposalOf,
  verdict,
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
const AI_FAILED =
  "알아듣지 못했습니다. 잠시 뒤 다시 보내 주세요. 식단·장보기·레시피 화면에서 직접 바꿀 수도 있습니다.";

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

async function openOnWeek() {
  await openUnlockedApp(WEEK, "2026-12-09");
  await openSheet();
}

const lines = () => screen.getAllByTestId("assistant-line");

describe("F2-24 1번 보내면 확인 화면에 세 줄이 보이고 식단은 아직 그대로다", () => {
  it("보던 주와 고른 요일을 함께 보낸다", async () => {
    await openOnWeek();
    expect(
      screen.getByText("다음 주 · 12.7(월) ~ 12.13(일) 기준"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("키보드의 마이크를 눌러 말로 넣을 수도 있습니다."),
    ).toBeOnTheScreen();

    await sendText(SENTENCE);

    expect(fake.proposalBodies).toEqual([
      {
        text: SENTENCE,
        viewedWeek: WEEK,
        selectedDay: "2026-12-09",
        // 묶음 가 줄을 그릴 줄 안다 (api-v3 7.4). 되묻기 대화를 그릴 줄 안다 (v3 F3-26, api-v3 8.5·8.7).
        // 묶음 바 새 재료 줄을 그릴 줄 안다 (F3-60, api-v3 14.3)
        features: [
          "bundle_ga_chat",
          "conversation",
          "bundle_ba_chat",
          "apply_request_key",
        ],
      },
    ]);
  });

  it("세 줄이 명세의 모양으로 보인다", async () => {
    await openOnWeek();
    await sendText(SENTENCE);

    expect(await screen.findByText("이렇게 바꿀까요?")).toBeOnTheScreen();
    const [wed, sat, rest] = lines();
    expect(
      within(wed).getByText("수 12.9 저녁 → 외식·스킵 고르기"),
    ).toBeOnTheScreen();
    expect(within(wed).getByText("지금: 연어 구이 + 밥")).toBeOnTheScreen();
    expect(within(wed).getByText("장보기: 연어 200 g 빠짐")).toBeOnTheScreen();
    expect(
      within(wed).getByText("이 날: ✓ 기준 충족 → – 판정 제외"),
    ).toBeOnTheScreen();
    expect(
      within(wed).getByText("외식인지 스킵인지 골라 주세요."),
    ).toBeOnTheScreen();
    expect(within(sat).getByText("토 12.12 점심 → 외식")).toBeOnTheScreen();
    expect(
      within(sat).getByText("장보기: 앞다리살 200 g 빠짐, 현미밥 7 → 6개"),
    ).toBeOnTheScreen();
    expect(within(rest).getByText("나머지를 새로 짭니다")).toBeOnTheScreen();
    expect(
      within(rest).getByText(
        "교체해 둔 끼니도 바뀝니다. 위 줄의 끼니, 외식·스킵·치팅 칸, 오늘보다 앞선 날은 그대로입니다.",
      ),
    ).toBeOnTheScreen();
    // 바뀌는 칸은 처음엔 접혀 있다 (16.5)
    expect(screen.queryByTestId("assistant-changed-cells")).toBeNull();
    await fireEvent.press(
      within(rest).getByRole("button", { name: "바뀌는 칸 2개 보기" }),
    );
    expect(
      within(rest).getByText("화 12.8 점심 · 제육볶음 + 밥 → 소고기 안심 + 밥"),
    ).toBeOnTheScreen();
    // 체크는 모두 넣음
    for (const row of lines()) {
      expect(within(row).getByRole("checkbox")).toBeChecked();
    }
  });

  it("목록을 받기만 해서는 식단을 바꾸지 않는다 (적용 요청이 없다)", async () => {
    await openOnWeek();
    await sendText(SENTENCE);
    await screen.findByText("이렇게 바꿀까요?");

    expect(fake.applyBodies).toEqual([]);
    expect(server.weeks[WEEK]).toEqual({ status: "draft" });
  });
});

describe("F2-24 2번 취소하면 아무것도 바뀌지 않는다", () => {
  it("취소를 누르면 시트가 닫히고 적용 요청이 없다", async () => {
    await openOnWeek();
    await sendText(SENTENCE);
    await screen.findByText("이렇게 바꿀까요?");

    await fireEvent.press(screen.getByRole("button", { name: "취소" }));

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.applyBodies).toEqual([]);
  });
});

describe("F2-24 3번 줄과 사유가 명세의 문구로 보인다", () => {
  const D = "2026-12-08";
  it.each([
    [
      "교체 (B2-19 3번)",
      line("l", { type: "swap_meal", date: D, slot: "lunch", recipeId: 1 }, [
        weekChange(WEEK, {
          cells: [
            {
              date: D,
              slot: "lunch",
              before: cell(D, "lunch", "recipe", "제육볶음 + 밥"),
              after: cell(D, "lunch", "recipe", "소고기 안심 + 밥"),
            },
          ],
        }),
      ]),
      [
        "화 12.8 점심 → 소고기 안심 + 밥",
        "지금: 제육볶음 + 밥",
        "650 kcal · 단백질 55 g",
      ],
    ],
    [
      "해제 (B2-19 5번)",
      line(
        "l",
        { type: "release_meal_out", date: "2026-12-09", slot: "dinner" },
        [
          weekChange(WEEK, {
            cells: [
              {
                date: "2026-12-09",
                slot: "dinner",
                before: cell("2026-12-09", "dinner", "eat_out"),
                after: cell("2026-12-09", "dinner", "recipe", "연어 구이 + 밥"),
              },
            ],
            days: [
              {
                date: "2026-12-09",
                before: verdict("excluded"),
                after: verdict("missed"),
              },
            ],
          }),
        ],
      ),
      [
        "수 12.9 저녁 → 집에서 먹기",
        "들어갈 메뉴: 연어 구이 + 밥",
        "이 날: – 판정 제외 → ! 단백질 부족",
      ],
    ],
    [
      "기억해 두기 (B2-19 8번)",
      line(
        "l",
        {
          type: "remember_meal_out",
          date: "2026-12-11",
          slot: "lunch",
          kind: "eat_out",
        },
        [],
      ),
      [
        "기억해 두기: 금 12.11 점심 → 외식",
        "12.7(월) ~ 12.13(일) 식단은 아직 없습니다. 그 주 식단을 처음 만들 때(일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니를 표시합니다.",
      ],
    ],
    [
      "다시 짜 줘 (B2-20 1번)",
      line(
        "l",
        {
          type: "regenerate_week",
          weekStart: WEEK,
          seed: 1,
          keepPastDays: false,
        },
        [],
        ["keeps_out_meals"],
      ),
      [
        "12.7(월) ~ 12.13(일) 새로 짜기",
        "외식·스킵으로 표시한 끼니는 그대로 남습니다.",
      ],
    ],
    [
      "확정 (B2-20 2번)",
      line("l", { type: "confirm_week", weekStart: WEEK }, []),
      ["12.7(월) ~ 12.13(일) 확정", "확정하면 장보기 목록이 만들어집니다."],
    ],
    [
      "집에 있음 (B2-20 3번)",
      line(
        "l",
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
      ["계란 → 집에 있음", "다음 주 장보기"],
    ],
    [
      "평가 (B2-20 4번)",
      line(
        "l",
        {
          type: "rate_meal",
          date: "2026-12-01",
          slot: "dinner",
          rating: "meh",
        },
        [],
      ),
      ["화 12.1 저녁 → 별로"],
    ],
  ])("%s", async (_name, proposalLine, texts) => {
    fake.proposal = proposalOf([proposalLine]);
    await openOnWeek();
    await sendText("문장");

    await screen.findByText("이렇게 바꿀까요?");
    for (const text of texts) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  it.each([
    [
      note("no_candidates", { date: "2026-12-08", slot: "lunch" }),
      "화 12.8 점심: 바꿀 수 있는 메뉴가 없습니다. 이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 모두 지키는 다른 메뉴가 없습니다.",
    ],
    [
      note("not_a_candidate", { date: "2026-12-08", slot: "lunch" }),
      "화 12.8 점심: 말한 메뉴로는 바꿀 수 없습니다. 이틀 연속 같은 메뉴가 되거나, 같은 날 단백질이 겹치거나, 하루 기준에서 멀어집니다.",
    ],
    [
      note("cheat_cell", { date: "2026-12-13", slot: "lunch" }),
      "일 12.13 점심은 치팅밀이라 바꿀 수 없습니다. 치팅 요일과 끼니는 설정에서 바꿉니다.",
    ],
    [
      note("past_week", { date: "2026-11-25", slot: "dinner" }),
      "수 11.25 저녁은 지난 주라 바꿀 수 없습니다.",
    ],
    [
      note("not_understood", { quote: "언젠가 외식" }),
      '"언젠가 외식": 무엇을 할지 알아듣지 못했습니다. 날짜와 끼니를 넣어 다시 말해 주세요. 예: 수요일 저녁 외식',
    ],
    [
      // F2-46 2번: 4주 뒤의 주(12.28 주)보다 뒤 (B-7)
      note("too_far_ahead", { date: "2027-01-06", slot: "dinner" }),
      "수 1.6 저녁: 식단이 없는 주는 4주 뒤까지만 기억해 둘 수 있습니다.",
    ],
    [
      note("no_plan", { date: "2026-12-02", slot: "dinner" }),
      "수 12.2 저녁: 이 주는 아직 식단이 없습니다. 식단 화면에서 새로 짜기를 먼저 해 주세요.",
    ],
    [
      note("confirmed_week", { weekStart: WEEK }),
      "확정한 주는 새로 짤 수 없습니다.",
    ],
    [
      note("not_on_shopping_list", { quote: "치즈" }),
      "치즈: 이 주 장보기 목록에 없는 품목입니다.",
    ],
    [
      note("future_meal", { date: "2026-12-09", slot: "dinner" }),
      "수 12.9 저녁: 아직 지나지 않은 끼니는 평가할 수 없습니다.",
    ],
    [
      note("lunch_recipes_too_few", { weekStart: WEEK }),
      "12.7(월) ~ 12.13(일) 새로 짜기: 점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
    ],
    [
      note("out_of_scope", { quote: "AI 잠금 코드 바꿔 줘" }),
      '"AI 잠금 코드 바꿔 줘": 이 일은 말로 시킬 수 없습니다. 지금은 끼니의 외식·스킵·교체·해제, 새로 짜기·확정, 장보기 집에 있음, 평가를 말로 시킬 수 있습니다.',
    ],
  ])("사유 %#: 할 수 없는 것 묶음에 문구", async (reasonNote, text) => {
    fake.proposal = proposalOf([], [reasonNote]);
    await openOnWeek();
    await sendText("문장");

    expect(await screen.findByText("할 수 없는 것")).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
    // 줄이 없으면 머리와 적용 막대가 없다 (16.4)
    expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull();
    expect(screen.queryByTestId("assistant-apply-bar")).toBeNull();
  });

  it("범위 밖 + 화면 안내: 문장과 단추, 누르면 시트를 닫고 그 탭으로 (B2-20 5번)", async () => {
    fake.proposal = proposalOf(
      [],
      [
        note("out_of_scope", {
          quote: "쿠팡에서 주문해 줘",
          screen: "shopping",
        }),
      ],
    );
    await openOnWeek();
    await sendText("쿠팡에서 주문해 줘");

    expect(
      await screen.findByText(
        '"쿠팡에서 주문해 줘": 이 일은 말로 시킬 수 없습니다. 장보기 화면에서 할 수 있습니다.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "장보기 화면으로 가기" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
  });

  it("줄도 사유도 없으면 알아듣지 못함 한 칸", async () => {
    fake.proposal = proposalOf([], []);
    await openOnWeek();
    await sendText("음");

    expect(
      await screen.findByText(
        "무엇을 할지 알아듣지 못했습니다. 날짜와 끼니를 넣어 다시 말해 주세요. 예: 수요일 저녁 외식",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F2-24 4번 AI 실패: 실패 문구, 입력한 글은 입력칸에 남는다", () => {
  it.each([
    ["ai_failed", { ok: false, reason: "ai_failed" }, AI_FAILED],
    ["서버 500", { ok: false, reason: "unexpected", status: 500 }, AI_FAILED],
    [
      "too_many_steps",
      { ok: false, reason: "too_many_steps" },
      "한 번에 하기에는 일이 많습니다. 두세 개씩 나눠서 다시 말해 주세요.",
    ],
  ])("%s", async (_name, answer, text) => {
    fake.proposal = answer as AssistantFake["proposal"];
    await openOnWeek();
    await sendText(SENTENCE);

    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
      "defaultValue",
      SENTENCE,
    );
    expect(jest.mocked(Haptics.notificationAsync)).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it.each([
    [
      "ai_disabled",
      "심바가 AI를 꺼서 보내지 못했습니다. 쓰고 싶으면 심바에게 요청해 주세요.",
    ],
    [
      "ai_consent_required",
      "AI 사용 동의가 필요합니다. 이 창을 닫고 말로 시키기를 다시 누르면 동의 화면이 나옵니다.",
    ],
  ] as const)(
    "쓰는 중에 %s(403): 14.6 문구, 입력은 칸에 남고 /api/me를 다시 읽는다 (F3-08 5번)",
    async (reason, text) => {
      await openOnWeek();
      fake.access = reason;
      const meReads = server.calls.filter(
        (call) => call === "GET /api/me",
      ).length;
      await sendText(SENTENCE);

      expect(await screen.findByText(text)).toBeOnTheScreen();
      expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
        "defaultValue",
        SENTENCE,
      );
      expect(
        server.calls.filter((call) => call === "GET /api/me").length,
      ).toBeGreaterThan(meReads);
    },
  );
});

describe("F2-24 6번 고르기 줄: 고르기 전에는 적용되지 않고, 외식을 고르면 외식으로 보인다", () => {
  it("고르기 전 적용 단추를 누를 수 없고 안내가 보인다", async () => {
    await openOnWeek();
    await sendText(SENTENCE);
    await screen.findByText("이렇게 바꿀까요?");

    expect(
      screen.getByText("외식·스킵을 고르지 않은 줄이 1개 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (3)" })).toBeDisabled();

    await fireEvent.press(
      within(lines()[0]).getByRole("button", { name: "외식" }),
    );

    expect(
      within(lines()[0]).getByText("수 12.9 저녁 → 외식"),
    ).toBeOnTheScreen();
    expect(
      within(lines()[0]).queryByText("외식인지 스킵인지 골라 주세요."),
    ).toBeNull();
    expect(screen.getByText("3줄을 적용합니다.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (3)" })).toBeEnabled();
  });

  it("문장에 있던 외식 줄도 스킵으로 바꿀 수 있다 (16.5)", async () => {
    await openOnWeek();
    await sendText(SENTENCE);
    await screen.findByText("이렇게 바꿀까요?");

    await fireEvent.press(
      within(lines()[1]).getByRole("button", { name: "스킵" }),
    );

    expect(
      within(lines()[1]).getByText("토 12.12 점심 → 스킵"),
    ).toBeOnTheScreen();
  });

  it("고르기 줄을 빼면 고르지 않아도 적용할 수 있다", async () => {
    await openOnWeek();
    await sendText(SENTENCE);
    await screen.findByText("이렇게 바꿀까요?");

    await fireEvent.press(within(lines()[0]).getByRole("checkbox"));

    // 앞 줄을 뺐으므로 새로 짜기도 함께 빠진다 (16.5)
    expect(screen.getByRole("button", { name: "적용 (1)" })).toBeEnabled();
  });
});

describe("F2-24 7번 글 길이 4,000자 경계와 레시피 초안", () => {
  it("앞뒤 공백을 뗀 뒤 4,000자는 보내진다", async () => {
    await openOnWeek();
    const text = `  ${"가".repeat(4000)}  `;
    await sendText(text);

    expect(fake.proposalBodies).toHaveLength(1);
    expect(screen.getByText("4,000 / 4,000자")).toBeOnTheScreen();
  });

  it("4,001자는 안내가 보이고 보낼 수 없으며 글이 남는다", async () => {
    await openOnWeek();
    const text = "가".repeat(4001);
    await fireEvent.changeText(screen.getByLabelText("말로 시키기 입력"), text);

    expect(
      screen.getByText("4,000자까지 보낼 수 있습니다. 지금 4,001자입니다."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    await fireEvent(screen.getByLabelText("말로 시키기 입력"), "submitEditing");
    expect(fake.proposalBodies).toEqual([]);
  });

  it("3,800자를 넘으면 미리 글자 수를 보인다", async () => {
    await openOnWeek();
    await fireEvent.changeText(
      screen.getByLabelText("말로 시키기 입력"),
      "가".repeat(3801),
    );

    expect(screen.getByText("3,801 / 4,000자")).toBeOnTheScreen();
  });

  it("빈 글·빈칸뿐인 글은 보낼 수 없다", async () => {
    await openOnWeek();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    await fireEvent.changeText(
      screen.getByLabelText("말로 시키기 입력"),
      "   ",
    );
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
  });

  it("서버가 길이로 거절하면(400·413) 글이 너무 김 문구", async () => {
    fake.proposal = { ok: false, reason: "payload_too_large", status: 413 };
    await openOnWeek();
    await sendText("😀".repeat(10));

    expect(
      await screen.findByText("글이 너무 깁니다. 줄여서 다시 보내 주세요."),
    ).toBeOnTheScreen();
  });

  it("서버가 레시피 초안을 돌려주면 확인 화면 대신 레시피 추가 폼으로 간다", async () => {
    fake.proposal = {
      ok: true,
      recipeDraft: {
        input: {
          name: "닭갈비 + 밥",
          slot: "dinner",
          mainProtein: "chicken",
          kcal: 700,
          proteinG: 50,
          carbG: 80,
          fatG: 20,
          ingredients: [],
        },
        notes: {},
      } as never,
    };
    await openOnWeek();
    await sendText("닭갈비 추가해 줘");

    await waitFor(() =>
      expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull(),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
  });
});

describe("묶음 가 대화 줄 (api-v3 7.4, design-v3 38.9·36장)", () => {
  it("남은 끼니 넣기 줄: 제목, 넣을 칸의 지금 메뉴, 이틀 연속 경고", async () => {
    const tofu = "두부 김치찌개 + 밥";
    const placeLine = line(
      "line-1",
      {
        type: "place_leftover",
        date: "2026-12-09",
        slot: "lunch",
        targetDate: "2026-12-10",
        targetSlot: "dinner",
      },
      [
        weekChange(WEEK, {
          cells: [
            {
              before: cell("2026-12-10", "dinner", "recipe", "연어 구이 + 밥"),
              after: cell("2026-12-10", "dinner", "recipe", tofu),
              date: "2026-12-10",
              slot: "dinner",
            },
          ],
        }),
      ],
    );
    fake.proposal = proposalOf([
      {
        ...placeLine,
        preview: {
          ...placeLine.preview,
          outcome: {
            ok: true,
            warnings: ["consecutive_days", "replaces_two_meal"],
            unchanged: false,
            replaced: null,
            verdict: verdict("met"),
            refills: [],
          },
        },
      },
    ]);
    await openOnWeek();
    await sendText("김치찌개 남은 거 목요일 저녁에 먹을게");

    const [row] = await screen.findAllByTestId("assistant-line");
    expect(
      within(row).getByText(
        "두부 김치찌개 + 밥 남은 끼니를 목 12.10 저녁에 넣기",
      ),
    ).toBeOnTheScreen();
    expect(within(row).getByText("지금: 연어 구이 + 밥")).toBeOnTheScreen();
    expect(
      within(row).getByText("이틀 연속으로 먹게 됩니다."),
    ).toBeOnTheScreen();
  });

  it("휴지통으로 숨기기 줄: {이름} 휴지통으로 옮기기", async () => {
    server.recipes = [
      {
        ...(server.recipes[0] ?? {}),
        id: 41,
        name: "오징어볶음 + 밥",
      } as (typeof server.recipes)[number],
    ];
    fake.proposal = proposalOf([
      line(
        "line-1",
        { type: "set_recipe_hidden", recipeId: 41, hidden: true },
        [],
      ),
    ]);
    await openOnWeek();
    await sendText("오징어볶음 레시피 지워 줘");

    const [row] = await screen.findAllByTestId("assistant-line");
    expect(within(row).getByText(/휴지통으로 옮기기$/)).toBeOnTheScreen();
  });

  const placeNote = (
    reason: Parameters<typeof note>[0],
    target: {
      targetDate: string;
      targetSlot: "lunch" | "dinner" | "snack";
    } | null,
  ) =>
    note(reason, {
      date: "2026-12-09",
      slot: "lunch",
      actionType: "place_leftover",
      targetDate: target?.targetDate ?? null,
      targetSlot: target?.targetSlot ?? null,
    });

  it.each([
    [
      placeNote("other_week", {
        targetDate: "2026-12-14",
        targetSlot: "lunch",
      }),
      "월 12.14 점심: 남은 끼니는 만든 끼니(수 12.9 점심)와 같은 주에만 넣을 수 있습니다.",
    ],
    [
      placeNote("not_after_first_meal", {
        targetDate: "2026-12-08",
        targetSlot: "dinner",
      }),
      "화 12.8 저녁: 남은 끼니는 만든 끼니(수 12.9 점심)보다 뒤의 칸에만 넣을 수 있습니다.",
    ],
    [
      placeNote("not_lunch_dinner", {
        targetDate: "2026-12-10",
        targetSlot: "snack",
      }),
      "목 12.10 간식: 남은 끼니는 점심·저녁 칸에만 넣을 수 있습니다.",
    ],
    [
      placeNote("not_recipe_cell", {
        targetDate: "2026-12-12",
        targetSlot: "dinner",
      }),
      "토 12.12 저녁: 외식·스킵·치팅 칸이라 남은 끼니를 넣을 수 없습니다.",
    ],
    [
      placeNote("not_two_meal", null),
      "수 12.9 점심: 두 끼 메뉴가 아니라 넣을 남은 끼니가 없습니다. 두 끼 분량은 레시피 수정에서 켭니다.",
    ],
    // 넣으려던 칸이 오지 않으면 처음 끼니 + "남은 끼니"
    [
      placeNote("other_week", null),
      "수 12.9 점심 남은 끼니: 만든 끼니와 같은 주에만 넣을 수 있습니다.",
    ],
    [
      placeNote("not_recipe_cell", null),
      "수 12.9 점심 남은 끼니: 외식·스킵·치팅 칸에는 넣을 수 없습니다.",
    ],
    // 평가 거절의 not_recipe_cell은 지금 문구 그대로
    [
      note("not_recipe_cell", {
        date: "2026-12-09",
        slot: "dinner",
        actionType: "rate_meal",
      }),
      "수 12.9 저녁: 외식·스킵한 끼니는 평가할 수 없습니다.",
    ],
  ] as const)("남은 끼니 거절 문구 (v2 16.6): %#", async (reasonNote, text) => {
    fake.proposal = proposalOf([], [reasonNote]);
    await openOnWeek();
    await sendText("남은 거 다음 주 월요일 점심에 먹을게");

    expect(await screen.findByText(text)).toBeOnTheScreen();
  });
});

describe("16.3 기다리는 동안", () => {
  it("알아듣는 중… 과 그만두기. 그만두면 늦게 온 결과를 버린다", async () => {
    let release: () => void = () => {};
    fake.holdProposal = new Promise<void>((resolve) => {
      release = resolve;
    });
    await openOnWeek();
    await fireEvent.changeText(
      screen.getByLabelText("말로 시키기 입력"),
      SENTENCE,
    );
    const sending = fireEvent.press(
      screen.getByRole("button", { name: "보내기" }),
    );

    expect(await screen.findByText("알아듣는 중…")).toBeOnTheScreen();
    expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
      "editable",
      false,
    );
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "그만두기" }));
    });
    release();
    await sending;

    expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull();
  });
});
