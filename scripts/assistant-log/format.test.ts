import { describe, expect, it } from "vitest";
import { MASKED } from "../../domain/assistant-log.ts";
import { fenced, formatAssistantLogFile, kstDateTime } from "./format.ts";
import type { DownloadedLog } from "./read-logs.ts";

// B3-79 4번: 줄마다 B3-74 1번의 것이 사람이 읽을 수 있는 꼴이고, 가린 몸 정보는 가린 채다. 문장은 모두 지어낸 것이다(★24).

const BASE: DownloadedLog = {
  id: 7,
  createdAt: new Date("2027-01-05T23:12:03.000Z"),
  path: "sentence",
  entry: "first",
  conversationId: null,
  turnNo: null,
  userText: "73킬로로 기록해 줘",
  context: {
    today: "2027-01-06",
    viewedWeek: "2027-01-04",
    selectedDay: null,
    features: ["apply_request_key"],
    bodyInfoIncluded: true,
    previousTurns: 0,
  },
  steps: [
    {
      call: 1,
      tools: [
        {
          name: "propose_record_weight",
          input: { date: "2027-01-06", weightKg: MASKED },
          result: { ok: true, preview: { weightKg: MASKED } },
        },
        { name: "propose_mark_meal_out", input: { day: "thu" }, result: null },
      ],
    },
    { call: 2, tools: [] },
  ],
  draft: null,
  reply: {
    kind: "proposal",
    text: "몸무게를 기록할게요.",
    lines: [{ action: { type: "record_weight", weightKg: MASKED }, ok: true }],
    notes: [],
  },
  answerCheck: null,
  failure: null,
  failureDetail: null,
  durationMs: 4200,
  aiCalls: 2,
  aiUsageIds: [11, 12],
  promptRef: {
    commit: "abc1234",
    assistantPromptHash: "0123456789ab",
    draftPromptHash: null,
  },
  applyState: "applied",
  applyResult: {
    lines: [{ type: "record_weight", weightKg: MASKED }],
    rejected: null,
    reason: null,
  },
  appliedAt: new Date("2027-01-05T23:13:00.000Z"),
  usages: [
    {
      id: 11,
      calledAt: new Date("2027-01-05T23:12:01.000Z"),
      kind: "assistant",
      model: "claude-test",
      inputTokens: 1200,
      outputTokens: 80,
      cacheWriteTokens: 0,
      cacheReadTokens: 1000,
      approxUsd: "0.001200",
    },
  ],
};

function format(logs: DownloadedLog[]) {
  return formatAssistantLogFile({
    from: "2027-01-05",
    to: "2027-01-11",
    account: "admin@example.com",
    target: "production",
    downloadedAt: new Date("2027-01-12T00:00:00.000Z"),
    logs,
  });
}

describe("formatAssistantLogFile", () => {
  it("머리에 기간·계정·줄 수·주의가 있다", () => {
    const text = format([BASE]);
    expect(text).toContain("# 말로 시키기 기록 2027-01-05 ~ 2027-01-11");
    expect(text).toContain("- 계정: admin@example.com (운영)");
    expect(text).toContain("- 기록 줄: 1개");
    expect(text).toContain("- 내려받은 때: 2027-01-12 09:00:00 (한국)");
    expect(text).toContain("커밋하지 않습니다");
  });

  it("한 줄의 절: 한국 시각·길·대화·걸린 시간·내 문장·문맥·도구 순서·응답·적용·사용량·지시문", () => {
    const text = format([BASE]);
    expect(text).toContain("## 1. 2027-01-06 08:12:03 · 한 문장 일 · 첫 문장");
    expect(text).toContain("- 기록 줄 번호: 7");
    expect(text).toContain("- 대화: 대화 아님");
    expect(text).toContain("- 걸린 시간: 4.2초\n");
    expect(text).toContain("- 실패: 없음");
    expect(text).toContain("- 적용: 적용함, 적용한 때 2027-01-06 08:13:00");
    expect(text).toContain("```text\n73킬로로 기록해 줘\n```");
    expect(text).toContain("- 앱이 알린 기능: apply_request_key");
    expect(text).toContain("- 몸 정보 줄: 넣음 (값은 남기지 않음)");
    expect(text).toContain("**AI 호출 1 · 도구 1: `propose_record_weight`**");
    expect(text).toContain("**AI 호출 1 · 도구 2: `propose_mark_meal_out`**");
    expect(text).toContain("결과: 서버가 돌리지 않음");
    expect(text).toContain("**AI 호출 2**: 도구 없음");
    expect(text).toContain("- 종류: 할 일 목록");
    expect(text).toContain("할 일 줄 1개");
    expect(text).toContain("### 적용 결과");
    expect(text).toContain(
      "| 11 | assistant | claude-test | 1200 | 80 | 0 | 1000 | 0.001200 |",
    );
    expect(text).toContain("읽지 못한 사용량 줄: 12");
    expect(text).toContain(
      "- 커밋 abc1234 · 대화 지시문 0123456789ab · 초안 지시문 없음",
    );
  });

  it("가린 값은 [가림] 그대로이고, 문장 밖에서 몸 정보 숫자를 다시 만들지 않는다", () => {
    const text = format([BASE]);
    expect(text).toContain(`"weightKg": "${MASKED}"`);
    // 73은 내 문장(그대로 두는 칸)에만 있다
    expect(text.split("73").length - 1).toBe(1);
  });

  it("60초를 넘은 줄은 앱이 시간 초과로 보았다고 적고, 실패·대화·적용 사유를 보인다", () => {
    const text = format([
      {
        ...BASE,
        path: "conversation",
        entry: "continue",
        conversationId: 3,
        turnNo: 2,
        durationMs: 61_500,
        failure: "ai_failed",
        failureDetail: "timeout",
        reply: null,
        applyState: "rejected",
        applyResult: {
          lines: [],
          rejected: null,
          reason: "conversation_ended",
        },
        appliedAt: null,
        aiUsageIds: [],
        usages: [],
      },
    ]);
    expect(text).toContain("· 대화 · 이어 말하기");
    expect(text).toContain("- 대화: 대화 3번의 2턴");
    expect(text).toContain("61.5초 — 60초를 넘어 앱은 시간 초과로 보았을 것");
    expect(text).toContain("- 실패: AI가 답하지 못함 (ai_failed) — timeout");
    expect(text).toContain("- 적용: 거절됨 (사유 conversation_ended)");
    expect(text).toContain("없음 (실패한 요청)");
    expect(text).toContain("AI 호출 2번, 사용량 줄 없음.");
  });

  it("초안·답 검사가 있으면 절이 생기고, 할 일 목록이 아니면 적용은 해당 없음", () => {
    const text = format([
      {
        ...BASE,
        path: "recipe_draft",
        draft: {
          source: "link",
          menu: null,
          link: {
            url: "https://example.com/r",
            ok: true,
            reason: null,
            chars: 3000,
          },
          result: null,
        },
        answerCheck: {
          reason: "unverified_numbers",
          numbers: [999],
          text: "지어낸 답",
        },
        applyState: null,
        applyResult: null,
        appliedAt: null,
      },
    ]);
    expect(text).toContain("### 레시피 초안");
    expect(text).toContain('"chars": 3000');
    expect(text).toContain("### 답 검사가 거른 것");
    expect(text).toContain("- 적용: 해당 없음 (할 일 목록이 아님)");
    expect(text).not.toContain("### 적용 결과");
  });

  it("기록이 없으면 그렇게 적는다", () => {
    expect(format([])).toContain("이 기간에 남은 기록이 없습니다.");
  });

  it("내 문장에 ``` 가 있어도 울타리가 깨지지 않는다", () => {
    expect(fenced("a ``` b", "text")).toBe("````text\na ``` b\n````");
    expect(fenced("plain")).toBe("```\nplain\n```");
  });

  it("한국 시각으로 찍는다", () => {
    expect(kstDateTime(new Date("2027-01-04T15:00:00.000Z"))).toBe(
      "2027-01-05 00:00:00",
    );
  });
});
