import "server-only";

/**
 * E2E 서버의 가짜 AI (앱 Maestro 흐름용). 실제 Claude 대신 대본 파일에 적어 둔 응답을 돌려준다.
 *
 * - 켜는 법: 서버를 띄울 때 환경 변수 E2E_AI_SCRIPT=<대본 JSON 경로>. 대본은 요청마다 다시 읽는다 (서버를 다시 띄우지 않고 고칠 수 있다).
 * - **E2E 서버에서만 켜진다.** 다음을 모두 만족할 때만 쓰고, 하나라도 어긋나면 켜지 않고 오류를 던진다(500, 조용히 실제 AI로 가지 않는다):
 *   Vercel이 아님(VERCEL·VERCEL_ENV·VERCEL_URL 없음), 오늘 고정(E2E_TODAY)이 켜져 있음, 앱의 DB가 E2E용 로컬 DB(127.0.0.1:54329,
 *   db/e2e/local-target.ts와 같은 검사). 그래서 운영·개발 서버에서는 켜질 수 없다.
 * - 대화 루프(할 일 목록·답·레시피 고르기), 레시피 초안, 사진 판독(B3-70)이 대본으로 돈다. 그 밖의 흐름(잠금, 미리 보기, 적용, 답 검사)은 실제 그대로다.
 * - 대본에 없는 문장은 AI 서비스 실패와 같다 (`ai_failed`). 서버 로그에 한 줄 남긴다.
 * - **AI 사용량을 남긴다 (묶음 바 B3-60, OBS-2)**: 대본이 답을 돌려줄 때마다(형식이 틀린 답 null 포함, 실제 AI와 같다) 요청 주인의
 *   `ai_usage`에 실제와 같은 종류로 한 줄, 모델 이름 E2E_FAKE_AI_MODEL, 토큰 0. 대본의 실패(AI 서비스 실패 흉내)는 남기지 않는다.
 *   그래서 E2E로 "승인 화면 사용량이 X에만 늘었다"(QA3-01 3번)를 볼 수 있다. 실제 AI 호출의 기록 방식은 그대로다.
 *
 * 대본 형식은 README "화면 테스트 (E2E)"의 "가짜 AI"와 e2e/ai-scripts/의 예.
 */
import { readFileSync } from "node:fs";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { isLocalE2eTarget } from "../../db/e2e/local-target.ts";
import type { UserId } from "../../domain/account.ts";
import type { AiUsageKind } from "../../domain/ai-usage.ts";
import { INGREDIENT_UNITS } from "../../domain/ingredient.ts";
import { PhotoNutritionModelOutput } from "../../domain/photo-nutrition.ts";
import { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import { recordAiUsage } from "../ai-usage.ts";
import {
  type AskAssistantModel,
  AssistantModelError,
  type ModelReply,
} from "../assistant/proposal.ts";
import { isTodayFixed } from "../fixed-today.ts";
import type { AskPhotoNutritionModel } from "./photo-nutrition-model.ts";
import type { AskRecipeDraftModel } from "./recipe-draft-model.ts";
import { strictToolLimitError } from "./tool-limits.ts";

export const E2E_AI_SCRIPT_ENV = "E2E_AI_SCRIPT";

/** 가짜 AI가 남기는 사용량 줄의 모델 이름 (B3-60). 실제 호출(AI_MODEL)과 가른다. */
export const E2E_FAKE_AI_MODEL = "e2e-fake";

/** 가짜 AI 호출 하나의 사용량 (토큰 0). */
function recordFakeUsage(userId: UserId, kind: AiUsageKind): Promise<void> {
  return recordAiUsage({
    userId,
    kind,
    model: E2E_FAKE_AI_MODEL,
    usage: { input_tokens: 0, output_tokens: 0 },
  });
}

type Env = Record<string, string | undefined>;

const ToolCall = z
  .object({ name: z.string(), input: z.record(z.string(), z.unknown()) })
  .strict();

/**
 * 대본.
 * - proposals: 사용자 문장(앞뒤 공백을 뗀 글자 그대로)마다 AI 응답들. turns[n]은 n번째 AI 호출이 부르는 도구들이다.
 *   대화의 이어 말하기(B3-38)도 그 턴의 사용자 문장으로 찾는다(되묻기는 ask_clarification 도구 하나, e2e/ai-scripts/b3-38.json).
 *   빈 배열이거나 turns가 모자라면 도구 없이 끝낸다. fail: true면 AI 서비스 실패(ai_failed).
 * - recipeDrafts: 레시피 초안 호출. 프롬프트에 match 글자가 들어 있는 첫 항목을 쓴다. output은 초안 모델의 답 그대로
 *   (domain/recipe-draft.ts의 RecipeDraftModelOutput), null이면 형식이 틀린 답. fail: true면 AI 서비스 실패.
 * - photoReads: 사진 판독 호출 (B3-70). 요청의 재료 단위가 unit과 같은 첫 항목(unit이 없으면 어느 단위든)을 쓴다. 사진은 보지 않는다.
 *   output은 판독 모델의 답 그대로(domain/photo-nutrition.ts의 PhotoNutritionModelOutput), null이면 형식이 틀린 답. fail: true면 AI 실패.
 * - 세 목록의 항목 모두 delayMs(선택, 0~MAX_SCRIPT_DELAY_MS 밀리초)를 받는다. 그만큼 기다린 뒤 답하거나 실패한다.
 *   앱의 "읽는 중"·"보내는 중" 같은 기다림 화면을 Maestro가 찍을 수 있게 하려는 것이다(F3-65 design-v3 60.3). 실제 AI 길에는 없다.
 *   대화(proposals)는 AI 호출(turns 한 칸)마다 기다린다. 대본에 없는 문장은 기다리지 않는다.
 */
/** 대본 한 항목이 기다릴 수 있는 가장 긴 시간. 대본 실수로 E2E 서버가 오래 붙잡히지 않게 한다. */
export const MAX_SCRIPT_DELAY_MS = 30_000;

const Delay = z.number().int().min(0).max(MAX_SCRIPT_DELAY_MS).optional();

const Script = z
  .object({
    proposals: z
      .array(
        z
          .object({
            text: z.string(),
            fail: z.boolean().optional(),
            delayMs: Delay,
            turns: z.array(z.array(ToolCall)).optional(),
          })
          .strict(),
      )
      .default([]),
    recipeDrafts: z
      .array(
        z
          .object({
            match: z.string().min(1),
            fail: z.boolean().optional(),
            delayMs: Delay,
            // 만드는 법(B-5)이 생기기 전의 대본도 그대로 읽히게 steps는 없으면 null
            output: RecipeDraftModelOutput.extend({
              steps: z.string().nullable().default(null),
            })
              .nullable()
              .optional(),
          })
          .strict(),
      )
      .default([]),
    photoReads: z
      .array(
        z
          .object({
            unit: z.enum(INGREDIENT_UNITS).optional(),
            fail: z.boolean().optional(),
            delayMs: Delay,
            output: PhotoNutritionModelOutput.strict().nullable().optional(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();

export type E2eAiScript = z.infer<typeof Script>;

/** 대본 항목의 delayMs만큼 기다린다 (없거나 0이면 바로). */
function waitFor(entry: { delayMs?: number | undefined } | undefined) {
  const ms = entry?.delayMs ?? 0;
  if (ms === 0) return Promise.resolve();
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

function databaseTarget(env: Env): { host: string; port: number } | null {
  const url = env.DATABASE_URL;
  if (!isSet(url)) return null;
  try {
    const parsed = new URL(url);
    return { host: parsed.hostname, port: Number(parsed.port) };
  } catch {
    return null;
  }
}

/** 가짜 AI를 켜도 되는 서버인지 (Vercel 아님 + 오늘 고정 + E2E 로컬 DB). */
export function isE2eAiAllowed(env: Env): boolean {
  const target = databaseTarget(env);
  return isTodayFixed(env) && target !== null && isLocalE2eTarget(target, env);
}

function loadScript(path: string): E2eAiScript {
  const parsed = Script.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!parsed.success) {
    throw new Error(
      `[E2E 가짜 AI] 대본 형식이 틀렸습니다 (${path}): ${parsed.error.issues
        .map((issue) => `${issue.path.join(".")} ${issue.message}`)
        .join(", ")}`,
    );
  }
  return parsed.data;
}

/**
 * 이번 사용자 문장이 든 메시지의 자리 (data/assistant/proposal.ts의 모양): 글자로 된 마지막 사용자 메시지다.
 * 첫 문장은 "문맥\n\n문장: …", 대화의 이어 말하기(B3-38)는 앞 턴들 뒤의 "문장: …"이다. 도구 결과 메시지는 글자가 아니다.
 */
function sentenceIndexOf(messages: Anthropic.MessageParam[]): number {
  return messages.findLastIndex(
    (message) => message.role === "user" && typeof message.content === "string",
  );
}

/** 이번 사용자 문장을 꺼낸다. */
function userTextOf(messages: Anthropic.MessageParam[]): string | null {
  const message = messages[sentenceIndexOf(messages)];
  if (message === undefined || typeof message.content !== "string") return null;
  const marker = "\n\n문장: ";
  const at = message.content.lastIndexOf(marker);
  if (at >= 0) return message.content.slice(at + marker.length).trim();
  const prefix = "문장: ";
  return message.content.startsWith(prefix)
    ? message.content.slice(prefix.length).trim()
    : null;
}

function replyOf(
  turn: number,
  calls: readonly z.infer<typeof ToolCall>[],
): ModelReply {
  const toolUses = calls.map((call, index) => ({
    id: `e2e-${turn}-${index}-${call.name}`,
    name: call.name,
    input: call.input,
  }));
  return {
    stopReason: toolUses.length === 0 ? "end_turn" : "tool_use",
    content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
    toolUses,
  };
}

/**
 * 대본으로 도는 가짜 AI 두 개. 환경 변수가 없으면 null(실제 AI를 쓴다).
 * 환경 변수가 있는데 E2E 서버가 아니면 오류를 던진다.
 */
export function e2eAiModels(env: Env = process.env): {
  askModel: AskAssistantModel;
  askRecipeModel: AskRecipeDraftModel;
  askPhotoModel: AskPhotoNutritionModel;
} | null {
  const path = env[E2E_AI_SCRIPT_ENV];
  if (!isSet(path)) return null;
  if (!isE2eAiAllowed(env)) {
    throw new Error(
      `[E2E 가짜 AI] ${E2E_AI_SCRIPT_ENV}는 E2E 서버(Vercel 아님, E2E_TODAY, DB 127.0.0.1:54329)에서만 켤 수 있습니다`,
    );
  }

  const askModel: AskAssistantModel = async ({
    userId,
    messages,
    tools,
    usageKind,
  }) => {
    // 실제 API의 strict 한도를 가짜 AI도 본다: 넘으면 실제처럼 ai_failed (BUG-NA-1)
    const limitError = strictToolLimitError(tools);
    if (limitError !== null) {
      console.warn(`[E2E 가짜 AI] API 한도를 넘는 도구 목록: ${limitError}`);
      throw new AssistantModelError("E2E 도구 한도", "tool_limit");
    }
    const text = userTextOf(messages);
    const entry = loadScript(path).proposals.find(
      (proposal) => proposal.text.trim() === text,
    );
    await waitFor(entry);
    if (entry === undefined || entry.fail === true) {
      console.warn(
        `[E2E 가짜 AI] ${entry === undefined ? "대본에 없는 문장" : "대본의 실패"}: ${text ?? "(문장 없음)"}`,
      );
      throw new AssistantModelError(
        "E2E 대본",
        entry === undefined ? "script_missing" : "script_fail",
      );
    }
    // 이번 문장 뒤의 AI 응답 수 (앞 턴의 되묻기는 세지 않는다)
    const turn = messages
      .slice(sentenceIndexOf(messages) + 1)
      .filter((message) => message.role === "assistant").length;
    await recordFakeUsage(userId, usageKind ?? "assistant");
    return replyOf(turn, entry.turns?.[turn] ?? []);
  };

  const askRecipeModel: AskRecipeDraftModel = async ({ userId, prompt }) => {
    const entry = loadScript(path).recipeDrafts.find((draft) =>
      prompt.includes(draft.match),
    );
    await waitFor(entry);
    if (entry === undefined || entry.fail === true) {
      console.warn(
        `[E2E 가짜 AI] 레시피 초안: ${entry === undefined ? "대본에 없음" : "대본의 실패"}`,
      );
      throw new AssistantModelError(
        "E2E 대본",
        entry === undefined ? "script_missing" : "script_fail",
      );
    }
    await recordFakeUsage(userId, "recipe_draft");
    return entry.output ?? null;
  };

  const askPhotoModel: AskPhotoNutritionModel = async ({ userId, unit }) => {
    const entry = loadScript(path).photoReads.find(
      (read) => read.unit === undefined || read.unit === unit,
    );
    await waitFor(entry);
    if (entry === undefined || entry.fail === true) {
      console.warn(
        `[E2E 가짜 AI] 사진 판독(${unit}): ${entry === undefined ? "대본에 없음" : "대본의 실패"}`,
      );
      throw new AssistantModelError(
        "E2E 대본",
        entry === undefined ? "script_missing" : "script_fail",
      );
    }
    await recordFakeUsage(userId, "photo_read");
    return entry.output ?? null;
  };

  return { askModel, askRecipeModel, askPhotoModel };
}
