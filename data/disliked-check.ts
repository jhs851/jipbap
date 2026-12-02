import "server-only";

/**
 * 손으로 만든 레시피의 싫어하는 재료 검사 (v3 B3-28, design-v3 43장). 서버 전용이다. 결과 타입과 규칙은 domain/disliked-check.ts.
 *
 * - input: { recipeId?, ingredients }. ingredients는 레시피 폼의 재료 줄 그대로다 (POST /api/recipes와 같은 모양).
 *   recipeId가 있으면 수정이다: 저장된 재료 종류와 같으면 AI를 부르지 않는다 (5번, 분량만 바꾼 것도 같다).
 * - 검사하는 사람: AI 켜짐 + 지금 문구 버전의 동의 + 싫어하는 재료 문장이 비어 있지 않음 (3번). 아니면 AI를 부르지 않는다.
 * - 문장은 요청한 사람 자기 것만 쓴다 (7번). 기존 재료 줄은 그 사람의 재료만 이름으로 바꾼다 (다른 사람의 재료 번호는 없는 재료와 같다).
 * - 판정 실패(시간 초과 8초, AI 오류, 이상한 응답, 서버에 AI 키 없음)는 failed다 (4번). 레시피는 저장하지 않는다 (저장은 앱이 따로 부른다).
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import {
  authUsers,
  ingredients,
  recipeIngredients,
  recipes,
  settings,
} from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type DislikedCheckResult,
  type DislikedCheckSkip,
  ingredientsChanged,
} from "../domain/disliked-check.ts";
import {
  type AskDislikedCheckModel,
  checkDislikedIngredients,
} from "./ai/disliked-check.ts";
import { hasCurrentAiConsent } from "./ai-consent.ts";

export type DislikedCheckDeps = {
  /** AI 판정. 서버에 AI 키가 없으면 undefined (그때는 failed). 테스트는 가짜를 넘긴다. */
  askModel?: AskDislikedCheckModel;
};

type Line =
  | { kind: "existing"; ingredientId: number }
  | { kind: "new"; name: string };

function readLines(value: unknown): Line[] | null {
  if (!Array.isArray(value)) return null;
  const lines: Line[] = [];
  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) return null;
    const line = raw as Record<string, unknown>;
    if (line.kind === "existing") {
      const id = Number(line.ingredientId);
      // 고르지 않은 줄은 이름이 없어 검사에서 빼고, 저장 때의 입력 검사가 알린다
      if (Number.isSafeInteger(id) && id > 0) {
        lines.push({ kind: "existing", ingredientId: id });
      }
    } else if (line.kind === "new") {
      if (typeof line.name === "string" && line.name.trim() !== "") {
        lines.push({ kind: "new", name: line.name.trim() });
      }
    } else return null;
  }
  return lines;
}

const notChecked = (skipped: DislikedCheckSkip): DislikedCheckResult => ({
  ok: true,
  status: "not_checked",
  ingredients: [],
  skipped,
});

export async function checkRecipeDislikes(
  userId: UserId,
  input: unknown,
  deps: DislikedCheckDeps,
  db: Database = getDb(),
): Promise<DislikedCheckResult> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, reason: "invalid_input" };
  }
  const raw = input as Record<string, unknown>;
  const lines = readLines(raw.ingredients);
  if (lines === null) return { ok: false, reason: "invalid_input" };
  let recipeId: number | null = null;
  if (raw.recipeId !== undefined && raw.recipeId !== null) {
    const id = Number(raw.recipeId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return { ok: false, reason: "not_found" };
    }
    recipeId = id;
  }

  const [user] = await db
    .select({ aiEnabled: authUsers.aiEnabled })
    .from(authUsers)
    .where(eq(authUsers.id, userId));
  if (user?.aiEnabled !== true) return notChecked("ai_disabled");
  if (!(await hasCurrentAiConsent(userId, db))) {
    return notChecked("ai_consent_required");
  }
  const [own] = await db
    .select({ text: settings.dislikedIngredients })
    .from(settings)
    .where(eq(settings.userId, userId));
  const dislikedText = own?.text.trim() ?? "";
  if (dislikedText === "") return notChecked("no_disliked_text");

  if (recipeId !== null) {
    const [stored] = await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), eq(recipes.userId, userId)));
    if (stored === undefined) return { ok: false, reason: "not_found" };
    const storedLines = await db
      .select({ ingredientId: recipeIngredients.ingredientId })
      .from(recipeIngredients)
      .where(eq(recipeIngredients.recipeId, recipeId));
    if (
      !ingredientsChanged(
        storedLines.map((line) => line.ingredientId),
        lines,
      )
    ) {
      return notChecked("ingredients_unchanged");
    }
  }

  const known = new Map(
    (
      await db
        .select({ id: ingredients.id, name: ingredients.name })
        .from(ingredients)
        .where(eq(ingredients.userId, userId))
    ).map((row) => [row.id, row.name]),
  );
  const names = [
    ...new Set(
      lines.flatMap((line) => {
        if (line.kind === "new") return [line.name];
        const name = known.get(line.ingredientId);
        return name === undefined ? [] : [name];
      }),
    ),
  ];
  if (names.length === 0) return notChecked("no_ingredients");

  if (deps.askModel === undefined) {
    return { ok: true, status: "failed", ingredients: [], skipped: null };
  }
  let found: string[] | null;
  try {
    found = await checkDislikedIngredients(deps.askModel, {
      dislikedText,
      ingredientNames: names,
    });
  } catch (error) {
    console.error("[싫어하는 재료 검사] 판정 실패", error);
    found = null;
  }
  if (found === null) {
    return { ok: true, status: "failed", ingredients: [], skipped: null };
  }
  return {
    ok: true,
    status: found.length > 0 ? "found" : "clean",
    ingredients: found,
    skipped: null,
  };
}
