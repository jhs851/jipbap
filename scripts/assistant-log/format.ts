/**
 * 내려받은 기록 줄을 사람이 읽을 Markdown 파일로 (순수, api-v3 19.8 "파일 모양", B3-79 4번).
 * 줄마다 한 절: 시각(한국), 길, 대화·턴, 걸린 시간, 내 문장, 문맥에 넣은 것, 도구 순서, 마지막 응답, 초안,
 * 답 검사, 실패, 적용 결과, AI 사용량, 지시문 해시·커밋. 가린 값은 `[가림]` 그대로 둔다(값을 다시 만들지 않는다).
 */
import type { DownloadedLog, DownloadedUsage } from "./read-logs.ts";

/** 앱이 말로 시키기를 포기하는 시간 (api-v3 19.3). 이보다 오래 걸린 줄은 앱이 시간 초과로 보았다. */
export const APP_TIMEOUT_MS = 60_000;

const KST_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function kstDateTime(date: Date): string {
  return KST_FORMAT.format(date);
}

const PATH_LABELS: Record<string, string> = {
  sentence: "한 문장 일",
  conversation: "대화",
  recipe_draft: "레시피 초안",
};
const ENTRY_LABELS: Record<string, string> = {
  first: "첫 문장",
  continue: "이어 말하기",
};
const FAILURE_LABELS: Record<string, string> = {
  ai_failed: "AI가 답하지 못함 (ai_failed)",
  too_many_steps: "도구 단계가 너무 많음 (too_many_steps)",
  body_ai_consent_required: "② 동의가 필요함 (body_ai_consent_required)",
  server_error: "서버 예외 (server_error)",
};
const APPLY_LABELS: Record<string, string> = {
  applied: "적용함",
  not_applied: "적용 안 함",
  rejected: "거절됨",
  unknown: "적용 모름 (앱이 적용 결과를 잇지 않음)",
};
const REPLY_KIND_LABELS: Record<string, string> = {
  proposal: "할 일 목록",
  answer: "답",
  clarification: "되묻기",
  menu_recommendation: "새 메뉴 추천",
  recipe_draft: "레시피 초안",
};

function labelOf(labels: Record<string, string>, value: string): string {
  return labels[value] ?? value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 글 안의 가장 긴 ` 줄보다 하나 긴 울타리로 감싼다(글에 ```가 있어도 깨지지 않게). */
export function fenced(text: string, language = ""): string {
  const longest = Math.max(
    0,
    ...[...text.matchAll(/`+/g)].map((match) => match[0].length),
  );
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${text}\n${fence}`;
}

function json(value: unknown): string {
  return fenced(JSON.stringify(value, null, 2), "json");
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}초`;
}

function durationLine(ms: number): string {
  return ms > APP_TIMEOUT_MS
    ? `${seconds(ms)} — 60초를 넘어 앱은 시간 초과로 보았을 것`
    : seconds(ms);
}

function applyLine(log: DownloadedLog): string {
  if (log.applyState === null) {
    return "해당 없음 (할 일 목록이 아님)";
  }
  const label = labelOf(APPLY_LABELS, log.applyState);
  const reason =
    isRecord(log.applyResult) && typeof log.applyResult.reason === "string"
      ? ` (사유 ${log.applyResult.reason})`
      : "";
  const at =
    log.appliedAt === null ? "" : `, 적용한 때 ${kstDateTime(log.appliedAt)}`;
  return `${label}${reason}${at}`;
}

function contextSection(context: unknown): string[] {
  if (!isRecord(context)) {
    return [json(context)];
  }
  const features = Array.isArray(context.features)
    ? context.features.map(String)
    : [];
  return [
    `- 오늘: ${String(context.today ?? "-")} · 본 주: ${String(context.viewedWeek ?? "-")} · 고른 날: ${String(context.selectedDay ?? "없음")}`,
    `- 앱이 알린 기능: ${features.length === 0 ? "없음" : features.join(", ")}`,
    `- 몸 정보 줄: ${context.bodyInfoIncluded === true ? "넣음 (값은 남기지 않음)" : "넣지 않음"}`,
    `- AI에게 다시 보낸 앞 턴: ${String(context.previousTurns ?? 0)}개`,
  ];
}

function stepsSection(steps: unknown): string[] {
  if (!Array.isArray(steps)) {
    return [json(steps)];
  }
  if (steps.length === 0) {
    return ["도구를 부르지 않았습니다."];
  }
  return steps.flatMap((step, stepIndex) => {
    if (!isRecord(step) || !Array.isArray(step.tools)) {
      return [json(step)];
    }
    const call = String(step.call ?? stepIndex + 1);
    if (step.tools.length === 0) {
      return [`**AI 호출 ${call}**: 도구 없음`];
    }
    return step.tools.flatMap((tool, toolIndex) => {
      if (!isRecord(tool)) {
        return [json(tool)];
      }
      return [
        `**AI 호출 ${call} · 도구 ${toolIndex + 1}: \`${String(tool.name)}\`**`,
        "",
        "입력",
        "",
        json(tool.input ?? null),
        "",
        tool.result === null || tool.result === undefined
          ? "결과: 서버가 돌리지 않음"
          : `결과\n\n${json(tool.result)}`,
      ];
    });
  });
}

function replySection(reply: unknown): string[] {
  if (reply === null || reply === undefined) {
    return ["없음 (실패한 요청)"];
  }
  if (!isRecord(reply)) {
    return [json(reply)];
  }
  const lines = Array.isArray(reply.lines) ? reply.lines : [];
  const notes = Array.isArray(reply.notes) ? reply.notes : [];
  return [
    `- 종류: ${labelOf(REPLY_KIND_LABELS, String(reply.kind))}`,
    ...(typeof reply.text === "string"
      ? ["", "글", "", fenced(reply.text, "text")]
      : []),
    ...(lines.length === 0
      ? []
      : ["", `할 일 줄 ${lines.length}개`, "", json(lines)]),
    ...(notes.length === 0 ? [] : ["", "메모", "", json(notes)]),
  ];
}

function usageTable(log: DownloadedLog): string[] {
  if (log.aiUsageIds.length === 0) {
    return [`AI 호출 ${log.aiCalls}번, 사용량 줄 없음.`];
  }
  const missing = log.aiUsageIds.filter(
    (id) => !log.usages.some((usage: DownloadedUsage) => usage.id === id),
  );
  return [
    `AI 호출 ${log.aiCalls}번.`,
    "",
    "| 사용량 줄 | 종류 | 모델 | 입력 | 출력 | 캐시 쓰기 | 캐시 읽기 | 어림 USD |",
    "|---|---|---|---|---|---|---|---|",
    ...log.usages.map(
      (usage) =>
        `| ${usage.id} | ${usage.kind} | ${usage.model} | ${usage.inputTokens} | ${usage.outputTokens} | ${usage.cacheWriteTokens} | ${usage.cacheReadTokens} | ${usage.approxUsd} |`,
    ),
    ...(missing.length === 0
      ? []
      : ["", `읽지 못한 사용량 줄: ${missing.join(", ")}`]),
  ];
}

function promptLine(promptRef: unknown): string {
  if (!isRecord(promptRef)) {
    return "- 없음";
  }
  const show = (value: unknown) =>
    value === null || value === undefined ? "없음" : String(value);
  return `- 커밋 ${show(promptRef.commit)} · 대화 지시문 ${show(promptRef.assistantPromptHash)} · 초안 지시문 ${show(promptRef.draftPromptHash)}`;
}

function logSection(log: DownloadedLog, index: number): string[] {
  const conversation =
    log.conversationId === null
      ? "대화 아님"
      : `대화 ${log.conversationId}번의 ${log.turnNo}턴`;
  const failure =
    log.failure === null
      ? "없음"
      : `${labelOf(FAILURE_LABELS, log.failure)}${log.failureDetail === null ? "" : ` — ${log.failureDetail}`}`;
  return [
    `## ${index + 1}. ${kstDateTime(log.createdAt)} · ${labelOf(PATH_LABELS, log.path)} · ${labelOf(ENTRY_LABELS, log.entry)}`,
    "",
    `- 기록 줄 번호: ${log.id}`,
    `- 대화: ${conversation}`,
    `- 걸린 시간: ${durationLine(log.durationMs)}`,
    `- 실패: ${failure}`,
    `- 적용: ${applyLine(log)}`,
    "",
    "### 내 문장",
    "",
    fenced(log.userText, "text"),
    "",
    "### 문맥에 넣은 것",
    "",
    ...contextSection(log.context),
    "",
    "### 도구 순서",
    "",
    ...stepsSection(log.steps),
    "",
    "### 마지막 응답",
    "",
    ...replySection(log.reply),
    ...(log.draft === null || log.draft === undefined
      ? []
      : ["", "### 레시피 초안", "", json(log.draft)]),
    ...(log.answerCheck === null || log.answerCheck === undefined
      ? []
      : ["", "### 답 검사가 거른 것", "", json(log.answerCheck)]),
    ...(log.applyResult === null || log.applyResult === undefined
      ? []
      : ["", "### 적용 결과", "", json(log.applyResult)]),
    "",
    "### AI 사용량",
    "",
    ...usageTable(log),
    "",
    "### 지시문",
    "",
    promptLine(log.promptRef),
    "",
  ];
}

export function formatAssistantLogFile(input: {
  from: string;
  to: string;
  account: string;
  target: "production" | "development";
  downloadedAt: Date;
  logs: readonly DownloadedLog[];
}): string {
  return [
    `# 말로 시키기 기록 ${input.from} ~ ${input.to} (한국 날짜, 양끝 포함)`,
    "",
    `- 계정: ${input.account} (${input.target === "production" ? "운영" : "개발 DB"})`,
    `- 기록 줄: ${input.logs.length}개`,
    `- 내려받은 때: ${kstDateTime(input.downloadedAt)} (한국)`,
    "- 이 파일에는 내 문장 원문이 들어 있습니다. 저장소 안에 두거나 커밋하지 않습니다. 가린 몸 정보는 [가림] 그대로입니다.",
    "",
    ...(input.logs.length === 0
      ? ["이 기간에 남은 기록이 없습니다.", ""]
      : input.logs.flatMap((log, index) => logSection(log, index))),
  ].join("\n");
}
