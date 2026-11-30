import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { AccessibilityInfo, Alert } from "react-native";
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
  note,
  proposalOf,
  SAT_LUNCH_OUT,
  WEEK,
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

/** B2-30 1번의 답 (api-v2 10.11 예) */
const PROTEIN_ANSWER =
  "이번 주 단백질이 모자란 날은 수요일(12월 9일, 118 g)과 금요일(12월 11일, 125 g)이에요.";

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
  installAssistantFake(fake, server);
});

afterEach(() => alert.mockRestore());

async function ask(text: string, initialUrl = "/") {
  await openUnlockedApp(WEEK, "2026-12-10", initialUrl);
  await openSheet();
  await sendText(text);
}

describe("F2-36 1번 답이 결과 영역에 보이고 적용이 없다 (18.3)", () => {
  it("머리 답 + 서버가 준 글 그대로, 적용 막대 없음, 식단은 그대로, VoiceOver가 답을 읽는다", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    fake.proposal = proposalOf([], [], PROTEIN_ANSWER);
    await ask("이번 주 단백질 모자란 날?");

    const answer = await screen.findByTestId("assistant-answer");
    expect(
      within(answer).getByRole("header", { name: "답" }),
    ).toBeOnTheScreen();
    expect(within(answer).getByText(PROTEIN_ANSWER)).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-apply-bar")).toBeNull();
    expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull();
    expect(screen.queryByText("할 수 없는 것")).toBeNull();
    expect(screen.queryByText("답은 적용하기 전 식단 기준입니다.")).toBeNull();
    expect(fake.applyBodies).toHaveLength(0);
    expect(announce).toHaveBeenCalledWith(PROTEIN_ANSWER);
    announce.mockRestore();
  });

  it("4번: 닫아도 보던 주·고른 요일·보던 탭이 그대로다", async () => {
    fake.proposal = proposalOf([], [], PROTEIN_ANSWER);
    await ask("이번 주 단백질 모자란 날?", "/shopping");
    await screen.findByTestId("assistant-answer");
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(screen.getByTestId("shopping-screen")).toBeOnTheScreen();
    expect(fake.proposalBodies[0]).toMatchObject({
      viewedWeek: WEEK,
      selectedDay: "2026-12-10",
    });
    // 다시 열면 같은 주 기준이고 답은 남지 않는다 (16.2)
    await openSheet();
    expect(
      screen.getByText("다음 주 · 12.7(월) ~ 12.13(일) 기준"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-answer")).toBeNull();
  });

  it("다음 문장을 보내면 이전 답은 새 결과로 바뀐다 (쌓이지 않는다)", async () => {
    fake.proposal = (body) =>
      proposalOf(
        [],
        [],
        body.text === "목요일 저녁 뭐야?"
          ? "목요일(12월 10일) 저녁은 연어 구이 + 밥이에요."
          : PROTEIN_ANSWER,
      );
    await ask("이번 주 단백질 모자란 날?");
    await screen.findByText(PROTEIN_ANSWER);
    await sendText("목요일 저녁 뭐야?");

    expect(
      await screen.findByText("목요일(12월 10일) 저녁은 연어 구이 + 밥이에요."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(PROTEIN_ANSWER)).toBeNull();
    expect(screen.getAllByTestId("assistant-answer")).toHaveLength(1);
  });
});

describe("F2-36 2번 답할 수 없는 질문 (B2-30 5번)", () => {
  it.each(["내일 비 와?", "제육볶음 어떻게 만들어?"])("%s", async (text) => {
    fake.proposal = proposalOf(
      [],
      [note("unanswerable_question", { quote: text })],
    );
    await ask(text);

    const notes = await screen.findAllByTestId("assistant-note");
    expect(
      within(notes[0] as never).getByText(
        "앱에 있는 식단·장보기·레시피·설정·평가·기억해 둔 일정에 대해서만 답할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-answer")).toBeNull();
    expect(screen.queryByTestId("assistant-apply-bar")).toBeNull();
  });
});

describe("F2-43 B-5 만드는 법 답 (design-v2 22.2, api-v2 10.11)", () => {
  it("적어 둔 만드는 법을 답 칸에 줄 바꿈 그대로 보인다", async () => {
    const steps =
      "제육볶음 + 밥 만드는 법\n1. 돼지고기를 양념에 재운다.\n2. 센 불에 5분 볶는다.";
    fake.proposal = proposalOf([], [], steps);
    await ask("제육볶음 어떻게 만들어?");

    const answer = await screen.findByTestId("assistant-answer");
    expect(within(answer).getByText(steps)).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-note")).toBeNull();
  });

  it("비어 있으면 사유 문구와 레시피 화면으로 가기, 누르면 시트를 닫는다", async () => {
    fake.proposal = proposalOf(
      [],
      [
        note("no_recipe_steps", {
          quote: "제육볶음 + 밥",
          screen: "recipes",
        }),
      ],
    );
    await ask("제육볶음 어떻게 만들어?");

    expect(
      await screen.findByText(
        "제육볶음 + 밥에 적어 둔 만드는 법이 없습니다. 레시피 화면에서 적어 둘 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-answer")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "레시피 화면으로 가기" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
  });
});

describe("18.3 답의 숫자를 확인하지 못함 (answer_unverified)", () => {
  it("답 칸 대신 할 수 없는 것 묶음에 문구", async () => {
    fake.proposal = proposalOf([], [note("answer_unverified")]);
    await ask("이번 주 단백질 모자란 날?");

    const notes = await screen.findAllByTestId("assistant-note");
    expect(
      within(notes[0] as never).getByText(
        "답을 확인하지 못해 보여 드리지 않았습니다. 질문을 조금 바꿔 다시 물어 주시거나, 식단·장보기·레시피 화면에서 직접 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-answer")).toBeNull();
  });
});

describe("F2-36 3번 답과 할 일 줄이 함께 오면 (B2-30 7번)", () => {
  it("답 → 적용 전 기준 한 줄 → 이렇게 바꿀까요? 줄 묶음 → 적용 막대", async () => {
    fake.proposal = proposalOf(
      [SAT_LUNCH_OUT],
      [],
      "지금 식단에서 모자란 날은 수요일·금요일이에요.",
    );
    await ask("토요일 점심 외식하고 이번 주 단백질 모자란 날 알려 줘");

    const answer = await screen.findByTestId("assistant-answer");
    expect(
      within(answer).getByText("답은 적용하기 전 식단 기준입니다."),
    ).toBeOnTheScreen();
    expect(screen.getByText("이렇게 바꿀까요?")).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-apply-bar")).toBeOnTheScreen();
    const headers = screen
      .getAllByRole("header")
      .map((header) => header.props.children)
      .filter((text) => text === "답" || text === "이렇게 바꿀까요?");
    expect(headers).toEqual(["답", "이렇게 바꿀까요?"]);
  });
});

describe("F2-36 5·6번 실패와 긴 답", () => {
  it("5번: AI 실패면 F2-24 4번과 같은 문구, 입력한 글은 남는다", async () => {
    fake.proposal = { ok: false, reason: "ai_failed" };
    await ask("이번 주 단백질 모자란 날?");

    expect(
      await screen.findByText(
        "알아듣지 못했습니다. 잠시 뒤 다시 보내 주세요. 식단·장보기·레시피 화면에서 직접 바꿀 수도 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("말로 시키기 입력")).toHaveProp(
      "defaultValue",
      "이번 주 단백질 모자란 날?",
    );
  });

  it("6번: 줄 바꿈이 든 긴 답을 자르지 않고 그대로 보인다 (줄 수 제한 없음, 길게 눌러 복사)", async () => {
    const long = [
      "이번 주 저녁이에요.",
      "월(12월 7일) 연어 구이 + 밥",
      "화(12월 8일) 대구 구이 + 밥",
      "수(12월 9일) 소고기 안심 + 밥",
      "목(12월 10일) 연어 구이 + 밥",
      "금(12월 11일) 돼지 목살 구이 + 밥",
      "토(12월 12일) 닭가슴살 스테이크 + 밥",
      "일(12월 13일) 치팅밀",
    ].join("\n");
    fake.proposal = proposalOf([], [], long);
    await ask("이번 주 저녁 다 알려 줘");

    const text = within(
      await screen.findByTestId("assistant-answer"),
    ).getByText(long);
    expect(text.props.numberOfLines).toBeUndefined();
    expect(text).toHaveProp("selectable", true);
  });

  it("6번: 모자란 날이 없다는 답도 같은 모양", async () => {
    fake.proposal = proposalOf(
      [],
      [],
      "이번 주에 단백질이 모자란 날은 없어요.",
    );
    await ask("이번 주 단백질 모자란 날?");

    expect(
      within(await screen.findByTestId("assistant-answer")).getByText(
        "이번 주에 단백질이 모자란 날은 없어요.",
      ),
    ).toBeOnTheScreen();
  });
});
