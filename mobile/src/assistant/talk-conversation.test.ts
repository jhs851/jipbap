import { conversationInfo } from "../../../domain/conversation.ts";
import {
  canContinue,
  remainingTurnsNotice,
  startConversation,
  withReply,
} from "./talk-conversation";
import { proposalOf, SAT_LUNCH_OUT } from "./testing/proposal-fixtures";

const ask = { kind: "clarification", text: "언제요?" } as const;

function upTo(turn: number) {
  let conversation = startConversation(
    "처음",
    "언제요?",
    conversationInfo(1, 1),
  );
  for (let next = 2; next <= turn; next += 1) {
    conversation = withReply(
      conversation,
      `말 ${next}`,
      ask,
      conversationInfo(1, next),
    );
  }
  return conversation;
}

describe("talk-conversation (design-v3 45.7)", () => {
  it("남은 횟수 알림은 8·9번째 응답 뒤만", () => {
    expect(remainingTurnsNotice(upTo(7))).toBeNull();
    expect(remainingTurnsNotice(upTo(8))).toBe(
      "이 대화에서 2번 더 말할 수 있습니다.",
    );
    expect(remainingTurnsNotice(upTo(9))).toBe(
      "다음 말이 이 대화의 마지막입니다. 하려는 일을 한 번에 말해 주세요.",
    );
    expect(remainingTurnsNotice(upTo(10))).toBeNull();
  });

  it("10번째가 되묻기면 끝남(가), 할 일 목록이면 열린 채로 이어 말할 수 없음(나)", () => {
    const ended = upTo(10);
    expect(ended.closed).toBe("limit");
    expect(canContinue(ended)).toBe(false);

    const withLines = withReply(
      upTo(9),
      "마지막",
      { kind: "proposal", proposal: proposalOf([SAT_LUNCH_OUT]).proposal },
      conversationInfo(1, 10),
    );
    expect(withLines.closed).toBeNull();
    expect(withLines.limitReached).toBe(true);
    expect(canContinue(withLines)).toBe(false);
    expect(withLines.turns).toHaveLength(10);
  });
});
