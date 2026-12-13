/**
 * 되묻기 대화 (v3 F3-26, design-v3 45장, api-v3 8.4~8.6). 서버는 가짜(assistant-fake)이고 AI는 부르지 않는다.
 * 대표 장면: 오늘 2026-12-06(일), 다음 주(2026-12-07) 초안을 보며 "다음 주에 외식 하나 넣어 줘" → 되묻기 → "토요일 점심" → 할 일 목록.
 */
import * as Haptics from "expo-haptics";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { conversationInfo } from "../../../domain/conversation.ts";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { readAssistantDraft, writeAssistantDraft } from "./assistant-draft";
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

const FIRST = "다음 주에 외식 하나 넣어 줘";
const QUESTION = "다음 주 무슨 요일 어느 끼니에 외식할까요?";
const ANSWER = "토요일 점심";
const ID = 12;
const AI_FAILED =
  "알아듣지 못했습니다. 잠시 뒤 다시 보내 주세요. 식단·장보기·레시피 화면에서 직접 바꿀 수도 있습니다.";

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

function clarification(turn: number) {
  return {
    ok: true,
    clarification: { question: `${QUESTION} (${turn})` },
    conversation: conversationInfo(ID, turn),
  };
}

beforeEach(() => {
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  installFakeServer(server);
  fake = createAssistantFake();
  fake.proposal = (body) =>
    body.text === FIRST
      ? {
          ok: true,
          clarification: { question: QUESTION },
          conversation: conversationInfo(ID, 1),
        }
      : proposalOf([SAT_LUNCH_OUT]);
  fake.message = (body) =>
    body.text === ANSWER
      ? {
          ...proposalOf([SAT_LUNCH_OUT]),
          conversation: conversationInfo(ID, 2),
        }
      : { ok: false, reason: "ai_failed" };
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

async function startConversation() {
  await openUnlockedApp(WEEK, "2026-12-09");
  await openSheet();
  await sendText(FIRST);
  await screen.findByLabelText(`AI, ${QUESTION}`);
}

async function reply(text: string) {
  await fireEvent.changeText(screen.getByLabelText("이어서 말하기"), text);
  await fireEvent.press(screen.getByRole("button", { name: "보내기" }));
}

/** 마지막으로 띄운 경고창의 버튼을 누른다 */
async function pressAlertButton(label: string) {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[];
  const button = buttons.find((item) => item.text === label);
  await act(async () => button?.onPress?.());
}

describe("F3-26 2번 되묻기가 오면 같은 시트 안에서 말풍선으로 이어진다 (45.2·45.3)", () => {
  it("첫 문장에 conversation 기능과 키를 싣고, 되묻기가 오면 대화 모양이 된다", async () => {
    writeAssistantDraft("");
    await startConversation();

    expect(fake.proposalBodies[0]?.text).toBe(FIRST);
    expect(fake.proposalKeys[0]).toMatch(/^talk-/);
    // 위쪽 입력칸·받아쓰기 도움말이 사라지고 보낸 문장은 내 말 말풍선
    expect(screen.queryByLabelText("말로 시키기 입력")).toBeNull();
    expect(
      screen.queryByText("키보드의 마이크를 눌러 말로 넣을 수도 있습니다."),
    ).toBeNull();
    expect(screen.getByLabelText(`내 말, ${FIRST}`)).toBeOnTheScreen();
    expect(
      screen.getByText("다음 주 · 12.7(월) ~ 12.13(일) 기준"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "AI가 되물은 대화는 설정의 AI > 대화 기록에 90일 동안 남습니다.",
      ),
    ).toBeOnTheScreen();
    // 아래 막대의 입력칸
    expect(screen.getByLabelText("이어서 말하기")).toBeOnTheScreen();
    // 보냈으므로 남겨 두던 입력칸 글은 비운다 (45.2 1번)
    expect(readAssistantDraft()).toBe("");
    // 되묻기가 옴은 진동 없음 (45.11)
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("이어 말하면 말이 쌓이고 마지막 할 일 목록 → 적용하면 conversationId를 함께 보낸다", async () => {
    await startConversation();
    await reply(ANSWER);

    expect(await screen.findByText("이렇게 바꿀까요?")).toBeOnTheScreen();
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]).toMatchObject({
      conversationId: ID,
      body: {
        text: ANSWER,
        viewedWeek: WEEK,
        selectedDay: "2026-12-09",
        features: [
          "bundle_ga_chat",
          "conversation",
          "bundle_ba_chat",
          "apply_request_key",
        ],
      },
    });
    expect(fake.messages[0]?.key).toMatch(/^talk-/);
    expect(fake.messages[0]?.key).not.toBe(fake.proposalKeys[0]);
    const mine = screen.getAllByTestId("talk-bubble-mine");
    expect(mine).toHaveLength(2);
    expect(screen.getByLabelText(`내 말, ${ANSWER}`)).toBeOnTheScreen();
    // 적용하기 전에는 아무것도 바뀌지 않았다 (B3-38 4번)
    expect(fake.applyBodies).toEqual([]);
    expect(server.weeks[WEEK]).toEqual({ status: "draft" });

    await fireEvent.press(screen.getByRole("button", { name: "적용 (1)" }));

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.applyBodies[0]?.conversationId).toBe(ID);
    // 적용으로 대화가 끝났으므로 그만두기를 따로 보내지 않는다
    expect(fake.ended).toEqual([]);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("할 일 목록 뒤에 이어 말하면 그 목록은 지난 할 일 칸이 되고 적용 부분은 다음 목록까지 없다", async () => {
    fake.message = (body) =>
      body.text === ANSWER
        ? {
            ...proposalOf([SAT_LUNCH_OUT]),
            conversation: conversationInfo(ID, 2),
          }
        : clarification(3);
    await startConversation();
    await reply(ANSWER);
    await screen.findByText("이렇게 바꿀까요?");

    await reply("아니 금요일로");

    const card = await screen.findByTestId("talk-past-lines");
    expect(
      within(card).getByText("할 일 목록 · 적용하지 않음"),
    ).toBeOnTheScreen();
    expect(within(card).getByText("토 12.12 점심 → 외식")).toBeOnTheScreen();
    expect(card.props.accessibilityLabel).toBe(
      "AI, 할 일 목록, 적용하지 않음, 토 12.12 점심 → 외식",
    );
    expect(screen.queryByText("이렇게 바꿀까요?")).toBeNull();
    expect(screen.queryByRole("button", { name: "적용 (1)" })).toBeNull();
  });

  it("답은 AI 말풍선이고 답할 수 없는 질문의 사유는 할 수 없는 것 묶음이다", async () => {
    fake.message = (body) =>
      body.text === "몇 끼야?"
        ? {
            ok: true,
            proposal: { lines: [], notes: [], answer: "다음 주는 14끼입니다." },
            conversation: conversationInfo(ID, 2),
          }
        : {
            ...proposalOf([], [note("unanswerable_question")]),
            conversation: conversationInfo(ID, 3),
          };
    await startConversation();
    await reply("몇 끼야?");

    expect(
      await screen.findByLabelText("AI, 다음 주는 14끼입니다."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("답")).toBeNull();

    await reply("비 와?");
    expect(await screen.findByText("할 수 없는 것")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "앱에 있는 식단·장보기·레시피·설정·평가·기억해 둔 일정에 대해서만 답할 수 있습니다.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-26 3번 10번을 다 쓰면 새 대화로 (45.7)", () => {
  it("8·9번째 응답 뒤에 남은 횟수를 알리고, 10번째가 되묻기면 끝남 판이 된다", async () => {
    let turn = 1;
    fake.message = () => {
      turn += 1;
      return clarification(turn);
    };
    await startConversation();
    for (let next = 2; next <= 7; next += 1) {
      await reply(`말 ${next}`);
      await screen.findByLabelText(`AI, ${QUESTION} (${next})`);
    }
    expect(
      screen.queryByText("이 대화에서 2번 더 말할 수 있습니다."),
    ).toBeNull();

    await reply("말 8");
    expect(
      await screen.findByText("이 대화에서 2번 더 말할 수 있습니다."),
    ).toBeOnTheScreen();
    await reply("말 9");
    expect(
      await screen.findByText(
        "다음 말이 이 대화의 마지막입니다. 하려는 일을 한 번에 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    await reply("말 10");

    expect(
      await screen.findByText(
        "이 대화에서 10번을 모두 주고받았습니다. 이어서 하려면 새 대화로 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByTestId("talk-bubble-mine")).toHaveLength(10);
    // 입력칸으로 더 보낼 수 없다
    expect(screen.queryByLabelText("이어서 말하기")).toBeNull();

    // 새 대화로: 빈 시트(처음 엶 모양)에서 새로 시작한다. 서버가 이미 끝낸 대화라 그만두기를 보내지 않는다
    await fireEvent.press(screen.getByRole("button", { name: "새 대화로" }));
    expect(screen.getByLabelText("말로 시키기 입력")).toBeOnTheScreen();
    expect(
      screen.getByText("키보드의 마이크를 눌러 말로 넣을 수도 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.queryAllByTestId("talk-bubble-mine")).toHaveLength(0);
    expect(fake.ended).toEqual([]);
    // 끝난 대화를 닫을 때는 묻지 않는다
    expect(alert).not.toHaveBeenCalled();
  });

  it("10번째가 할 일 목록이면 알림 줄과 새 대화로, 그 목록은 적용할 수 있고 닫으면 묻지 않고 대화를 끝낸다", async () => {
    let turn = 1;
    fake.message = () => {
      turn += 1;
      return turn === 10
        ? {
            ...proposalOf([SAT_LUNCH_OUT]),
            conversation: conversationInfo(ID, 10),
          }
        : clarification(turn);
    };
    await startConversation();
    for (let next = 2; next <= 10; next += 1) {
      await reply(`말 ${next}`);
    }
    expect(
      await screen.findByText(
        "이 대화에서는 더 말할 수 없습니다. 이 목록을 적용하거나 새 대화로 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "새 대화로" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (1)" })).toBeOnTheScreen();
    expect(screen.queryByLabelText("이어서 말하기")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(alert).not.toHaveBeenCalled();
    expect(fake.ended).toEqual([ID]);
  });

  it("다른 기기 등으로 이미 10번이면(conversation_turn_limit) 끝남 판", async () => {
    fake.message = () => ({ ok: false, reason: "conversation_turn_limit" });
    await startConversation();
    await reply("하나 더");
    expect(
      await screen.findByText(
        "이 대화에서 10번을 모두 주고받았습니다. 이어서 하려면 새 대화로 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });
});

describe("F3-26 4번 대화 중 시트를 닫으면 그만둘지 묻는다 (45.8)", () => {
  it("닫기 → 경고창. 계속하기면 대화 그대로, 그만두기면 닫히고 대화를 끝낸다", async () => {
    await startConversation();
    await fireEvent.changeText(
      screen.getByLabelText("이어서 말하기"),
      "쓰던 글",
    );

    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    expect(alert).toHaveBeenCalledWith(
      "대화를 그만둘까요?",
      "그만두면 이 대화에는 더 말할 수 없습니다. 주고받은 말은 대화 기록에 남습니다.",
      [
        expect.objectContaining({ text: "계속하기", style: "cancel" }),
        expect.objectContaining({ text: "그만두기", style: "destructive" }),
      ],
    );
    await pressAlertButton("계속하기");
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(screen.getByLabelText(`AI, ${QUESTION}`)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await pressAlertButton("그만두기");
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.ended).toEqual([ID]);
    // 진동 없음
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    // 다시 막대를 누르면 새 대화(처음 엶 모양)다
    await openSheet();
    expect(screen.getByLabelText("말로 시키기 입력")).toBeOnTheScreen();
    expect(screen.queryAllByTestId("talk-bubble-mine")).toHaveLength(0);
  });

  it("마지막 응답에 할 일 줄이 있으면 본문에 한 문장 더, 적용 부분의 취소도 같은 확인을 거친다", async () => {
    await startConversation();
    await reply(ANSWER);
    await screen.findByText("이렇게 바꿀까요?");

    await fireEvent.press(screen.getByRole("button", { name: "취소" }));
    expect(alert).toHaveBeenCalledWith(
      "대화를 그만둘까요?",
      "그만두면 이 대화에는 더 말할 수 없습니다. 주고받은 말은 대화 기록에 남습니다. 보이는 할 일은 적용되지 않습니다.",
      expect.any(Array),
    );
  });

  it("할 수 없는 것의 화면 안내 단추는 묻지 않고 닫고 대화를 끝낸다", async () => {
    fake.message = () => ({
      ...proposalOf(
        [],
        [note("out_of_scope", { quote: "쿠팡 주문", screen: "shopping" })],
      ),
      conversation: conversationInfo(ID, 2),
    });
    await startConversation();
    await reply("쿠팡 주문해 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "장보기 화면으로 가기" }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(alert).not.toHaveBeenCalled();
    expect(fake.ended).toEqual([ID]);
  });
});

describe("F3-26 6번 AI 실패·비행기 모드: 글이 남고 다시 보낼 수 있으며 턴이 늘지 않는다 (45.5)", () => {
  it("AI 실패면 아래 막대에 실패 알림, 글이 남고, 같은 글을 다시 보내면 같은 키", async () => {
    fake.message = () => ({ ok: false, reason: "ai_failed" });
    await startConversation();
    await reply("목요일");

    expect(await screen.findByText(AI_FAILED)).toBeOnTheScreen();
    expect(screen.getByDisplayValue("목요일")).toBeOnTheScreen();
    expect(screen.getAllByTestId("talk-bubble-mine")).toHaveLength(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );

    await fireEvent.press(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(fake.messages).toHaveLength(2));
    expect(fake.messages[1]?.key).toBe(fake.messages[0]?.key);

    // 글을 고쳐 보내면 새 키
    await reply("목요일 저녁");
    await waitFor(() => expect(fake.messages).toHaveLength(3));
    expect(fake.messages[2]?.key).not.toBe(fake.messages[0]?.key);
  });

  it("네트워크 실패(비행기 모드)도 같은 문구다", async () => {
    await startConversation();
    const working = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await reply("목요일");
    expect(await screen.findByText(AI_FAILED)).toBeOnTheScreen();
    expect(screen.getByDisplayValue("목요일")).toBeOnTheScreen();
    globalThis.fetch = working;
  });

  it("대화 중 다른 기기에서 끝남(conversation_ended)이면 끝남 판이 되고 입력한 글은 사라진다", async () => {
    fake.message = () => ({ ok: false, reason: "conversation_ended" });
    await startConversation();
    await reply("목요일");
    expect(
      await screen.findByText(
        "이 대화는 끝나 더 말할 수 없습니다. 새 대화로 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByDisplayValue("목요일")).toBeNull();
    expect(screen.getByRole("button", { name: "새 대화로" })).toBeOnTheScreen();
  });
});

describe("F3-26 7번 대화 중 서버가 ai_disabled (v2 14.6)", () => {
  it("14.6 문구가 아래 막대에 나오고 입력이 남는다", async () => {
    await startConversation();
    fake.access = "ai_disabled";
    await reply("목요일");
    expect(
      await screen.findByText(
        "심바가 AI를 꺼서 보내지 못했습니다. 쓰고 싶으면 심바에게 요청해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue("목요일")).toBeOnTheScreen();
    await waitFor(() =>
      expect(
        server.calls.filter((call) => call === "GET /api/me").length,
      ).toBeGreaterThan(1),
    );
  });
});

describe("적용 거절 (45.6)", () => {
  it("대화가 끝나 적용하지 않음이면 안내와 새 대화로", async () => {
    fake.conversationApplyRejection = "conversation_ended";
    await startConversation();
    await reply(ANSWER);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );
    expect(
      await screen.findByText(
        "이 대화가 끝나 적용하지 않았습니다. 새 대화로 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "새 대화로" })).toBeOnTheScreen();
  });

  it("목록을 만든 뒤 식단이 바뀜이면 다시 보내기가 마지막 내 말을 새 키로 이어 말한다", async () => {
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    };
    await startConversation();
    await reply(ANSWER);
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );
    expect(
      await screen.findByText(
        "적용하지 않았습니다. 목록을 만든 뒤 식단이 바뀌었습니다. 다시 보내 새 목록을 받아 주세요.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "다시 보내기" }));
    await waitFor(() => expect(fake.messages).toHaveLength(2));
    expect(fake.messages[1]?.body.text).toBe(ANSWER);
    expect(fake.messages[1]?.key).not.toBe(fake.messages[0]?.key);
  });
});

describe("F3-26 1번 한 문장 일은 v2와 같다", () => {
  it("할 일 목록이 바로 오면 말풍선 없이 v2 결과 영역이고 대화 주소를 부르지 않는다", async () => {
    await openUnlockedApp(WEEK, "2026-12-09");
    await openSheet();
    await sendText("토요일 점심 외식");
    expect(await screen.findByText("이렇게 바꿀까요?")).toBeOnTheScreen();
    expect(screen.queryAllByTestId("talk-bubble-mine")).toHaveLength(0);
    expect(screen.getByLabelText("말로 시키기 입력")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(alert).not.toHaveBeenCalled();
    expect(fake.ended).toEqual([]);
    expect(fake.messages).toEqual([]);
  });
});
