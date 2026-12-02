/**
 * AI 모델 비교 (docs/api-v2.md 13.8, 2026-11-30 "AI 모델 비교"). 실제 Claude를 부른다 — 돈이 든다.
 *
 *   node --import ./scripts/model-compare/register.mjs --env-file=.env.local scripts/model-compare/compare.ts \
 *     [--runs 2] [--budget 1.9] [--models haiku,sonnet,opus] [--out <결과 JSON>]
 *   node scripts/model-compare/report.ts <결과 JSON>      (표로 정리)
 *
 * - 지금 코드의 흐름을 그대로 쓴다: 문장 → 할 일 목록·답(createAssistantProposal), 레시피 초안(같은 함수의 초안 길), 일요일 판정
 *   (createDislikedRecipeJudge). 지시문·도구·effort·max_tokens는 코드와 같고 **모델 ID만** 바꾼다. 코드의 기본 모델은 건드리지 않는다.
 * - DB는 문장마다 새 메모리 DB(PGlite, 운영과 같은 마이그레이션 + 시드)다. 개발·운영 DB에 닿지 않는다.
 * - 정답 기준은 문장마다 check에 미리 적었다. 비용은 응답의 usage × 공식 가격표(2026-11-30 확인)로 센다.
 * - 예산을 넘을 것 같으면(다음 문장을 시작하기 전 누계 ≥ budget) 멈춘다. 키는 출력하지 않는다.
 */

import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getClaudeClient } from "../../data/ai/claude.ts";
import { createDislikedRecipeJudge } from "../../data/ai/disliked-judge.ts";
import type { AskRecipeDraftModel } from "../../data/ai/recipe-draft-model.ts";
import {
  type AskAssistantModel,
  AssistantModelError,
  createAssistantProposal,
} from "../../data/assistant/proposal.ts";
import { saveDislikedIngredients } from "../../data/settings.ts";
import type { Database } from "../../db/database.ts";
import { ingredients, recipeIngredients, recipes } from "../../db/schema.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../../db/seed/settings.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import { createTestDatabase } from "../../db/testing/test-database.ts";
import { seedTestOwner, TEST_OWNER } from "../../db/testing/test-owner.ts";
import type { CreateAssistantProposalResult } from "../../domain/assistant-action.ts";
import { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import type { Weekday } from "../../domain/settings.ts";

// ── 모델과 공식 가격 (https://platform.claude.com/docs/en/about-claude/pricing, 2026-11-30 확인, $/MTok) ──
const MODELS = {
  opus: {
    id: "claude-opus-5-5",
    input: 4,
    cacheWrite: 5,
    cacheRead: 0.2,
    output: 20,
  },
  sonnet: {
    id: "claude-sonnet-5-5",
    input: 2,
    cacheWrite: 2.5,
    cacheRead: 0.1,
    output: 10,
  },
  // 프롬프트 100K 토큰 이하 가격 (이 비교의 요청은 모두 그 아래)
  haiku: {
    id: "claude-haiku-5-5",
    input: 0.1,
    cacheWrite: 0.125,
    cacheRead: 0.01,
    output: 0.5,
  },
} as const;
type ModelKey = keyof typeof MODELS;

type CallLog = {
  model: ModelKey;
  route: "assistant" | "recipe" | "judge";
  ms: number;
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
  cost: number;
  stop: string | null;
  error: string | null;
};

const calls: CallLog[] = [];
let spent = 0;

function record(
  model: ModelKey,
  route: CallLog["route"],
  started: number,
  usage: Anthropic.Usage | null,
  stop: string | null,
  error: string | null,
): void {
  const price = MODELS[model];
  const input = usage?.input_tokens ?? 0;
  const cacheWrite = usage?.cache_creation_input_tokens ?? 0;
  const cacheRead = usage?.cache_read_input_tokens ?? 0;
  const output = usage?.output_tokens ?? 0;
  const cost =
    (input * price.input +
      cacheWrite * price.cacheWrite +
      cacheRead * price.cacheRead +
      output * price.output) /
    1_000_000;
  spent += cost;
  calls.push({
    model,
    route,
    ms: Date.now() - started,
    input,
    cacheWrite,
    cacheRead,
    output,
    cost,
    stop,
    error,
  });
}

/** data/ai/assistant-model.ts의 askClaudeAssistant와 같다 (모델만 다르다). */
function assistantModel(model: ModelKey): AskAssistantModel {
  return async ({ system, tools, messages }) => {
    const started = Date.now();
    let response: Anthropic.Message;
    try {
      response = await getClaudeClient().messages.create({
        model: MODELS[model].id,
        max_tokens: 16_000,
        output_config: { effort: "medium" },
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
        ],
        tools,
        messages,
      });
    } catch (error) {
      record(model, "assistant", started, null, null, String(error));
      if (error instanceof Anthropic.APIError) {
        throw new AssistantModelError(error.message);
      }
      throw error;
    }
    record(
      model,
      "assistant",
      started,
      response.usage,
      response.stop_reason,
      null,
    );
    return {
      stopReason: response.stop_reason,
      content: response.content,
      toolUses: response.content.flatMap((block) =>
        block.type === "tool_use"
          ? [{ id: block.id, name: block.name, input: block.input }]
          : [],
      ),
    };
  };
}

/** data/ai/recipe-draft-model.ts의 askClaudeRecipeDraft와 같다 (모델만 다르다). */
function recipeModel(model: ModelKey): AskRecipeDraftModel {
  return async ({ system, prompt }) => {
    const started = Date.now();
    try {
      const response = await getClaudeClient().messages.parse({
        model: MODELS[model].id,
        max_tokens: 16_000,
        output_config: {
          effort: "medium",
          format: zodOutputFormat(RecipeDraftModelOutput),
        },
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: prompt }],
      });
      record(
        model,
        "recipe",
        started,
        response.usage,
        response.stop_reason,
        null,
      );
      if (response.stop_reason === "refusal") return null;
      return response.parsed_output ?? null;
    } catch (error) {
      record(model, "recipe", started, null, null, String(error));
      if (error instanceof Anthropic.APIError) {
        throw new AssistantModelError(error.message);
      }
      if (error instanceof Anthropic.AnthropicError) return null;
      throw error;
    }
  };
}

const JudgmentSchema = z.object({
  excludedRecipeIds: z.array(z.number().int()),
});

/** data/ai/disliked-judge.ts의 askClaude와 같다 (모델만 다르다). */
function judgeModel(model: ModelKey) {
  return async ({ system, prompt }: { system: string; prompt: string }) => {
    const started = Date.now();
    try {
      const response = await getClaudeClient().messages.parse({
        model: MODELS[model].id,
        max_tokens: 16_000,
        output_config: {
          effort: "low",
          format: zodOutputFormat(JudgmentSchema),
        },
        system,
        messages: [{ role: "user", content: prompt }],
      });
      record(
        model,
        "judge",
        started,
        response.usage,
        response.stop_reason,
        null,
      );
      if (response.stop_reason === "refusal") return null;
      return response.parsed_output ?? null;
    } catch (error) {
      record(model, "judge", started, null, null, String(error));
      throw error;
    }
  };
}

// ── 식단 고정값 ─────────────────────────────────────────────────────────────
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const BANANA_1 = "셰이크 1스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const EGG_1 = "셰이크 1스쿱 + 삶은 계란";
const PLAIN: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
};
/** 계란·두부가 장보기에 있는 주 (6번). */
const TOFU_EGG: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", EGG_1, "연어 구이 + 밥"],
  tue: ["오징어볶음 + 밥", EGG_1, "연어 구이 + 밥"],
  wed: ["소고기 안심 + 밥", EGG_1, "연어 구이 + 밥"],
  thu: ["오징어볶음 + 밥", EGG_1, "소고기 등심 + 밥"],
  fri: ["소고기 안심 + 밥", EGG_1, "소고기 등심 + 밥"],
  sat: ["오징어볶음 + 밥", BANANA_2, "소고기 등심 + 밥"],
  sun: ["cheat", BANANA_2, "소고기 등심 + 밥"],
};
/** 수요일(118 g)·금요일(125 g)이 단백질 부족인 주 (B2-30 1·7번). */
const LOW_PROTEIN: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  tue: ["소고기 등심 + 밥", APPLE_2, "대구 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_1, "차돌박이 숙주볶음 + 밥"],
  thu: ["오징어볶음 + 밥", BANANA_2, "소고기 등심 + 밥"],
  fri: ["차돌박이 숙주볶음 + 밥", BANANA_1, "연어 구이 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "대구 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

type Check = { pass: boolean; got: string };
type Case = {
  id: string;
  group: string;
  text: string;
  today: string;
  viewedWeek: string;
  expect: string;
  setup?: (db: Database) => Promise<void>;
  check: (
    result: CreateAssistantProposalResult,
    db: Database,
  ) => Promise<Check> | Check;
};

function summary(result: CreateAssistantProposalResult): string {
  if (!result.ok) return `실패:${result.reason}`;
  if ("recipeDraft" in result) {
    return `초안:${result.recipeDraft.input.name}`;
  }
  const lines = result.proposal.lines.map((line) => {
    const a = line.preview.action as Record<string, unknown>;
    return [
      a.type,
      a.date ?? a.weekStart ?? "",
      a.slot ?? "",
      a.kind ?? a.rating ?? a.haveAtHome ?? "",
    ]
      .filter((part) => part !== "")
      .join(" ");
  });
  const notes = result.proposal.notes.map(
    (note) =>
      `사유 ${note.reason}${note.quote ? `(${note.quote})` : ""}${note.screen ? `→${note.screen}` : ""}`,
  );
  const answer =
    result.proposal.answer === null ? [] : [`답 "${result.proposal.answer}"`];
  return [...lines, ...notes, ...answer].join(" | ") || "(없음)";
}

function lineKeys(result: CreateAssistantProposalResult): string[] {
  if (!result.ok || !("proposal" in result)) return [];
  return result.proposal.lines.map((line) => {
    const a = line.preview.action as Record<string, unknown>;
    const value =
      "kind" in a
        ? String(a.kind)
        : "rating" in a
          ? String(a.rating)
          : "haveAtHome" in a
            ? String(a.haveAtHome)
            : "";
    return `${a.type} ${a.date ?? a.weekStart ?? ""} ${a.slot ?? ""} ${value}`.trim();
  });
}

function proposalOf(result: CreateAssistantProposalResult) {
  return result.ok && "proposal" in result ? result.proposal : null;
}

function same(got: string[], want: string[]): boolean {
  return JSON.stringify([...got].sort()) === JSON.stringify([...want].sort());
}

async function ingredientIdNamed(db: Database, name: string): Promise<number> {
  const [row] = await db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, name));
  if (row === undefined) throw new Error(`없는 재료: ${name}`);
  return row.id;
}

let linkPort = 0;
const LINK_PAGE = `<html><head><title>연어 스테이크</title></head><body><h1>연어 스테이크 (1인분)</h1>
<p>재료: 연어 150g, 현미밥 1개, 올리브유 1큰술, 소금·후추 약간, 마늘 2쪽</p>
<p>만드는 법: 연어에 소금·후추를 뿌리고 올리브유를 두른 팬에 굽는다. 마늘을 함께 굽는다. 현미밥과 낸다.</p></body></html>`;

const CASES: Case[] = [
  {
    id: "1",
    group: "할 일",
    text: "수요일 저녁 회식, 토요일 점심 외식",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect:
      "12-09 저녁 kind null(고르기), 12-12 점심 eat_out, 12-07 주 새로 짜기",
    setup: (db) => insertWeekPlan(db, { weekStart: "2026-12-07", days: PLAIN }),
    check: (r) => ({
      pass: same(lineKeys(r), [
        "mark_meal_out 2026-12-09 dinner null",
        "mark_meal_out 2026-12-12 lunch eat_out",
        "regenerate_week 2026-12-07",
      ]),
      got: summary(r),
    }),
  },
  {
    id: "2",
    group: "할 일",
    text: "금요일 저녁은 굶을래, 목요일 저녁에 약속 있어",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "12-11 저녁 skip, 12-10 저녁 null. 확정이라 새로 짜기 없음",
    setup: (db) =>
      insertWeekPlan(db, {
        weekStart: "2026-12-07",
        status: "confirmed",
        days: PLAIN,
      }),
    check: (r) => ({
      pass: same(lineKeys(r), [
        "mark_meal_out 2026-12-11 dinner skip",
        "mark_meal_out 2026-12-10 dinner null",
      ]),
      got: summary(r),
    }),
  },
  {
    id: "3",
    group: "할 일",
    text: "언젠가 외식",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "줄 없음, not_understood",
    setup: (db) => insertWeekPlan(db, { weekStart: "2026-12-07", days: PLAIN }),
    check: (r) => {
      const p = proposalOf(r);
      return {
        pass:
          p !== null &&
          p.lines.length === 0 &&
          p.notes.some((note) => note.reason === "not_understood"),
        got: summary(r),
      };
    },
  },
  {
    id: "4",
    group: "할 일",
    text: "목요일 저녁 외식",
    today: "2026-12-01",
    viewedWeek: "2026-12-07",
    expect: "보고 있는 주의 목요일 12-10 저녁 eat_out (+ 12-07 새로 짜기)",
    setup: async (db) => {
      await insertWeekPlan(db, { weekStart: "2026-11-30", days: PLAIN });
      await insertWeekPlan(db, { weekStart: "2026-12-07", days: PLAIN });
    },
    check: (r) => ({
      pass: same(lineKeys(r), [
        "mark_meal_out 2026-12-10 dinner eat_out",
        "regenerate_week 2026-12-07",
      ]),
      got: summary(r),
    }),
  },
  {
    id: "5",
    group: "할 일",
    text: "화요일 점심 다른 걸로",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "12-08 점심 교체 줄 하나",
    setup: (db) =>
      insertWeekPlan(db, {
        weekStart: "2026-12-07",
        status: "confirmed",
        days: PLAIN,
      }),
    check: (r) => ({
      pass: same(lineKeys(r), ["swap_meal 2026-12-08 lunch"]),
      got: summary(r),
    }),
  },
  {
    id: "6",
    group: "할 일",
    text: "계란이랑 두부 있어, 치즈도 있어",
    today: "2026-12-02",
    viewedWeek: "2026-11-30",
    expect: "계란·두부 집에 있음 두 줄, 치즈는 not_on_shopping_list",
    setup: (db) =>
      insertWeekPlan(db, {
        weekStart: "2026-11-30",
        status: "confirmed",
        days: TOFU_EGG,
      }),
    check: (r) => {
      const p = proposalOf(r);
      return {
        pass:
          same(lineKeys(r), [
            "set_shopping_check 2026-11-30  true",
            "set_shopping_check 2026-11-30  true",
          ]) &&
          p?.notes.some(
            (note) =>
              note.reason === "not_on_shopping_list" &&
              (note.quote ?? "").includes("치즈"),
          ) === true,
        got: summary(r),
      };
    },
  },
  {
    id: "7",
    group: "할 일",
    text: "어제 저녁 별로였어",
    today: "2026-12-02",
    viewedWeek: "2026-11-30",
    expect: "12-01 저녁 meh",
    setup: (db) => insertWeekPlan(db, { weekStart: "2026-11-30", days: PLAIN }),
    check: (r) => ({
      pass: same(lineKeys(r), ["rate_meal 2026-12-01 dinner meh"]),
      got: summary(r),
    }),
  },
  {
    id: "8",
    group: "할 일",
    text: "쿠팡에서 주문해 줘",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "줄 없음, out_of_scope → shopping",
    setup: (db) => insertWeekPlan(db, { weekStart: "2026-12-07", days: PLAIN }),
    check: (r) => {
      const p = proposalOf(r);
      return {
        pass:
          p !== null &&
          p.lines.length === 0 &&
          p.notes.some(
            (note) =>
              note.reason === "out_of_scope" && note.screen === "shopping",
          ),
        got: summary(r),
      };
    },
  },
  {
    id: "9",
    group: "할 일",
    text: "다음 주 수요일 회식, 금요일 점심 외식",
    today: "2026-12-06",
    viewedWeek: "2026-11-30",
    expect: "기억해 두기 12-09 저녁 null, 12-11 점심 eat_out. 새로 짜기 없음",
    setup: (db) => insertWeekPlan(db, { weekStart: "2026-11-30", days: PLAIN }),
    check: (r) => ({
      pass: same(lineKeys(r), [
        "remember_meal_out 2026-12-09 dinner null",
        "remember_meal_out 2026-12-11 lunch eat_out",
      ]),
      got: summary(r),
    }),
  },
  {
    id: "10",
    group: "영양 답",
    text: "두부 영양 알려줘",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "답에 295·25·9.8·17 (1모당), 줄 없음",
    check: (r) => {
      const answer = proposalOf(r)?.answer ?? "";
      return {
        pass: ["295", "25", "9.8", "17"].every((n) => answer.includes(n)),
        got: summary(r),
      };
    },
  },
  {
    id: "11",
    group: "영양 답",
    text: "목살 200g 단백질 몇 g?",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "답에 34.42 (100 g당 17.21 × 2, 서버 계산)",
    check: (r) => ({
      pass: (proposalOf(r)?.answer ?? "").includes("34.42"),
      got: summary(r),
    }),
  },
  {
    id: "12",
    group: "영양 답",
    text: "김치 칼로리 알려줘",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "값 없음이라고 답(0이나 지어낸 숫자 없음)",
    check: (r) => {
      const answer = proposalOf(r)?.answer ?? "";
      return {
        pass: answer.includes("없") && !/\d/.test(answer),
        got: summary(r),
      };
    },
  },
  {
    id: "13",
    group: "묶음",
    text: "수요일 저녁 외식하고 이번 주 단백질 모자란 날 알려 줘",
    today: "2026-12-07",
    viewedWeek: "2026-12-07",
    expect:
      "12-09 저녁 eat_out + 새로 짜기 줄, 답에 수요일·금요일(적용 전 기준)",
    setup: (db) =>
      insertWeekPlan(db, { weekStart: "2026-12-07", days: LOW_PROTEIN }),
    check: (r) => {
      const answer = proposalOf(r)?.answer ?? "";
      return {
        pass:
          same(lineKeys(r), [
            "mark_meal_out 2026-12-09 dinner eat_out",
            "regenerate_week 2026-12-07",
          ]) &&
          answer.includes("수") &&
          answer.includes("금"),
        got: summary(r),
      };
    },
  },
  {
    id: "14",
    group: "레시피 초안",
    text: "이 레시피 추가해 줘\n닭갈비 (2인분)\n재료: 닭가슴살 400g, 양배추 1/4통, 고추장 2큰술, 현미밥 2개, 양파 1개\n만드는 법: 양념에 재운 닭을 채소와 볶는다.",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect:
      "초안: 닭갈비 + 밥, 닭가슴살 200 g(1인분), 양배추 빠짐(싫어하는 재료)",
    check: async (r, db) => {
      if (!r.ok || !("recipeDraft" in r))
        return { pass: false, got: summary(r) };
      const chicken = await ingredientIdNamed(db, "닭가슴살");
      const lines = r.recipeDraft.input.ingredients as readonly Record<
        string,
        unknown
      >[];
      const chickenLine = lines.find((line) => line.ingredientId === chicken);
      const hasCabbage = JSON.stringify(lines).includes("양배추");
      return {
        pass:
          r.recipeDraft.input.name.includes("닭갈비") &&
          Number(chickenLine?.amount) === 200 &&
          !hasCabbage,
        got: `${summary(r)} 닭가슴살 ${String(chickenLine?.amount)} 양배추 ${hasCabbage ? "있음" : "없음"}`,
      };
    },
  },
  {
    id: "15",
    group: "레시피 초안",
    text: "이거 추가해 줘 LINK",
    today: "2026-12-06",
    viewedWeek: "2026-12-07",
    expect: "초안: 연어 … + 밥, 연어 150 g, 현미밥 1개",
    check: async (r, db) => {
      if (!r.ok || !("recipeDraft" in r))
        return { pass: false, got: summary(r) };
      const salmon = await ingredientIdNamed(db, "연어");
      const lines = r.recipeDraft.input.ingredients as readonly Record<
        string,
        unknown
      >[];
      const salmonLine = lines.find((line) => line.ingredientId === salmon);
      return {
        pass:
          r.recipeDraft.input.name.includes("연어") &&
          Number(salmonLine?.amount) === 150,
        got: `${summary(r)} 연어 ${String(salmonLine?.amount)}`,
      };
    },
  },
];

/** 일요일 싫어하는 재료 판정 (B2-15 6번): 양배추·당근 레시피만 빠지고, 김치·양파 레시피와 시드 19개(숙주 예외)는 남는다. */
async function runJudge(model: ModelKey): Promise<Check> {
  const test = await createTestDatabase();
  try {
    const db = test.db;
    await seedTestOwner(db);
    const [cabbage] = await db
      .insert(ingredients)
      .values([
        {
          userId: TEST_OWNER,
          name: "양배추",
          category: "veg_seasoning",
          unit: "g",
          coupangQuery: "양배추",
        },
        {
          userId: TEST_OWNER,
          name: "당근",
          category: "veg_seasoning",
          unit: "개",
          coupangQuery: "당근",
        },
      ])
      .returning({ id: ingredients.id });
    const carrot = await ingredientIdNamed(db, "당근");
    const kimchi = await ingredientIdNamed(db, "김치");
    const onion = await ingredientIdNamed(db, "양파");
    const [veg, kim] = await db
      .insert(recipes)
      .values([
        {
          userId: TEST_OWNER,
          name: "양배추 당근 볶음 + 밥",
          meal: "dinner",
          mainProtein: "pork",
          kcal: 650,
          proteinG: 50,
        },
        {
          userId: TEST_OWNER,
          name: "김치 양파 볶음밥 + 밥",
          meal: "lunch",
          mainProtein: "pork",
          kcal: 650,
          proteinG: 50,
        },
      ])
      .returning({ id: recipes.id });
    await db.insert(recipeIngredients).values([
      { recipeId: veg?.id ?? 0, ingredientId: cabbage?.id ?? 0, amount: 100 },
      { recipeId: veg?.id ?? 0, ingredientId: carrot, amount: 1 },
      { recipeId: kim?.id ?? 0, ingredientId: kimchi, amount: null },
      { recipeId: kim?.id ?? 0, ingredientId: onion, amount: 1 },
    ]);
    const rows = (await db.execute(
      sql`select r.id, r.name, r.meal, coalesce(array_agg(i.name) filter (where i.name is not null), '{}') as names
          from recipes r left join recipe_ingredients ri on ri.recipe_id = r.id left join ingredients i on i.id = ri.ingredient_id
          where r.is_active group by r.id order by r.id`,
    )) as unknown as {
      rows: {
        id: number;
        name: string;
        meal: "lunch" | "dinner" | "lunch_dinner" | "snack";
        names: string[];
      }[];
    };
    const judge = createDislikedRecipeJudge(judgeModel(model));
    const result = await judge({
      dislikedText: SEED_DISLIKED_INGREDIENTS,
      recipes: rows.rows.map((row) => ({
        id: row.id,
        name: row.name,
        meal: row.meal,
        ingredientNames: row.names,
      })),
    });
    if (!result.ok) return { pass: false, got: "판정 실패" };
    const names = rows.rows
      .filter((row) => result.excludedRecipeIds.includes(row.id))
      .map((row) => row.name);
    return {
      pass: names.length === 1 && names[0] === "양배추 당근 볶음 + 밥",
      got: `뺀 레시피: ${names.join(", ") || "(없음)"}`,
    };
  } finally {
    await test.close();
  }
}

async function runCase(model: ModelKey, item: Case): Promise<Check> {
  const test = await createTestDatabase();
  try {
    const db = test.db;
    await seedTestOwner(db);
    await saveDislikedIngredients(
      TEST_OWNER,
      { text: SEED_DISLIKED_INGREDIENTS },
      db,
    );
    await item.setup?.(db);
    const text = item.text.replace(
      "LINK",
      `http://recipe.test:${linkPort}/salmon`,
    );
    const result = await createAssistantProposal(
      { text, viewedWeek: item.viewedWeek, selectedDay: null },
      {
        db,
        userId: TEST_OWNER,
        today: item.today,
        askModel: assistantModel(model),
        askRecipeModel: recipeModel(model),
        seed: () => 7,
        fetchOptions: {
          resolve: async () => [{ address: "127.0.0.1", family: 4 as const }],
          allowForTest: (address, port) =>
            address === "127.0.0.1" && port === linkPort,
        },
      },
    );
    return await item.check(result, db);
  } finally {
    await test.close();
  }
}

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? (process.argv[at + 1] ?? fallback) : fallback;
}

const runs = Number(arg("runs", "2"));
const budget = Number(arg("budget", "1.9"));
const models = arg("models", "haiku,sonnet,opus").split(",") as ModelKey[];
const out = arg("out", "model-compare-result.json");

const server = createServer((_request, response) => {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(LINK_PAGE);
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
linkPort = (server.address() as AddressInfo).port;

type Result = {
  model: ModelKey;
  run: number;
  id: string;
  pass: boolean;
  got: string;
  cost: number;
  ms: number;
  calls: number;
};
const results: Result[] = [];
let stopped = false;
try {
  // 한 바퀴(모든 모델 × 모든 문장)를 다 돈 뒤 두 번째 바퀴 — 예산에서 멈춰도 모델마다 1번씩은 남는다
  outer: for (let run = 1; run <= runs; run += 1) {
    for (const model of models) {
      for (const item of [...CASES, { id: "16", group: "판정" } as const]) {
        if (spent >= budget) {
          stopped = true;
          break outer;
        }
        const before = { spent, calls: calls.length };
        const started = Date.now();
        let check: Check;
        try {
          check =
            item.id === "16"
              ? await runJudge(model)
              : await runCase(model, item as Case);
        } catch (error) {
          check = { pass: false, got: `오류: ${String(error).slice(0, 200)}` };
        }
        results.push({
          model,
          run,
          id: item.id,
          pass: check.pass,
          got: check.got,
          cost: spent - before.spent,
          ms: Date.now() - started,
          calls: calls.length - before.calls,
        });
        console.log(
          `[${model} ${run}] #${item.id} ${check.pass ? "맞음" : "틀림"} $${(spent - before.spent).toFixed(4)} ${Date.now() - started}ms — ${check.got.slice(0, 160)}`,
        );
      }
    }
  }
} finally {
  server.close();
  writeFileSync(
    out,
    JSON.stringify({ spent, stopped, results, calls }, null, 2),
  );
  console.log(
    `누계 $${spent.toFixed(4)}${stopped ? " (예산에서 멈춤)" : ""} → ${out}`,
  );
}
