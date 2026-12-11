import "server-only";

/**
 * 대화의 몸 정보 일 (v3 묶음 나 B3-44, docs/api-v3.md 8.8·8.14). 서버 전용이다. 줄 하나 = 기존 쓰기 함수 하나(저장은 적용에서만).
 *
 * - 몸 정보 저장(update_body_profile → save_body_profile): AI가 넘긴 값(사용자가 말한 것)에 저장된 몸 정보를 합치고, 기간을 주로 바꾸고,
 *   `PUT /api/body-profile`과 같은 검사를 한다(parseBodyProfileInput). 모자란 칸은 invalid_input + errors(code required) — AI가 되묻는다.
 *   지금 몸무게는 저장된 값으로 채우지 않는다(사용자가 이번에 말해야 한다. 건강 앱 몸무게가 직접 기록으로 바뀌지 않게).
 * - 몸무게 기록(record_weight): `PUT /api/weight-records/{date}`와 같은 검사·저장. 같은 날 건강 앱 줄이 있어도 직접이 이긴다.
 * - 하루 기준 바꾸기(recalculate_daily_standard → apply_daily_standard): 공식 추천(B3-43 getBodyRecommendation)과 같은 계산.
 *   앞 줄(몸 정보 저장·몸무게 기록)을 미리 돌린 상태에서 계산하므로 "아직 저장하지 않은 대화 값"으로 계산한 것과 같다.
 *   지금 몸무게가 오래됐으면 stale_weight(대화는 먼저 지금 몸무게를 되묻는다), 저장 불가·나이 밖·몸무게 없음은 사유.
 * - AI에게 돌려주는 도구 결과와 다음 턴에 다시 보내는 "보인 것"은 aiViewOfBodyPreview 하나로 만든다(팀 기본값 9):
 *   건강 앱 출처 값(지금 몸무게, 식에 쓴 키)으로 계산한 줄은 숫자 없이 numbersShownToUserOnly만. 몸 정보 저장 줄은 저장된 값과 합친
 *   본문(건강 앱 키가 있을 수 있음)을 싣지 않고 종류만.
 * - ① 없음은 사유(body_consent_required, 화면 안내), ② 없음은 그 턴 전체가 body_ai_consent_required다(bodyToolGate, proposal.ts).
 */
import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { bodyProfiles, weightRecords } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type { AssistantActionPreview } from "../../domain/assistant-action.ts";
import {
  type BodyAction,
  type BodyActionOutcome,
  type BodyActionRequest,
  type BodyProfileSaveBody,
  goalWeeksOf,
  isBodyAction,
} from "../../domain/assistant-body-action.ts";
import type { CurrentValue } from "../../domain/assistant-settings-action.ts";
import {
  parseBodyProfileInput,
  parseWeightRecordInput,
} from "../../domain/body-profile-input.ts";
import { canSendBodyInfoToAi, hasValidBodyConsent } from "../body-consent.ts";
import { saveBodyProfile, saveWeightRecord } from "../body-profile.ts";
import {
  applyBodyRecommendation,
  getBodyRecommendation,
} from "../body-recommendation.ts";
import { getSettings } from "../settings.ts";

type Value = string | number | boolean | null;

type Resolved =
  | { ok: true; action: BodyAction }
  | {
      ok: false;
      outcome: Extract<BodyActionOutcome, { ok: false }>;
    };

const BODY_REQUEST_TYPES: readonly string[] = [
  "update_body_profile",
  "record_weight",
  "recalculate_daily_standard",
];

/** 몸 정보 하려는 일인가 (정해진 record_weight 포함). */
export function isBodyRequest(request: {
  type: string;
}): request is BodyActionRequest {
  return BODY_REQUEST_TYPES.includes(request.type);
}

/** 하루 기준 줄인가 (하려는 일·정해진 일 둘 다). 목록 맨 뒤(앞 줄을 적용한 상태)에서 계산한다. */
export function isDailyStandardRequest(request: { type: string }): boolean {
  return (
    request.type === "recalculate_daily_standard" ||
    request.type === "apply_daily_standard"
  );
}

/**
 * 대화에서 몸 정보 도구를 쓸 수 있는가 (B3-44 4번, 팀 기본값 4).
 * - no_storage: ① 없음·거둠·다시 동의 전 → 몸 정보 화면으로 안내(사유), 아무것도 저장하지 않음
 * - no_ai: ① 있음, ② 없음(또는 AI 꺼짐·AI 동의 없음) → 그 턴 전체가 ② 필요(body_ai_consent_required)
 */
export async function bodyToolGate(
  userId: UserId,
  db: Database,
): Promise<"ok" | "no_storage" | "no_ai"> {
  if (!(await hasValidBodyConsent(userId, "body_storage", db))) {
    return "no_storage";
  }
  return (await canSendBodyInfoToAi(userId, db)) ? "ok" : "no_ai";
}

type ProfileRow = typeof bodyProfiles.$inferSelect;

async function profileRowOf(
  tx: Database,
  userId: UserId,
): Promise<ProfileRow | undefined> {
  const [row] = await tx
    .select()
    .from(bodyProfiles)
    .where(eq(bodyProfiles.userId, userId));
  return row;
}

async function weightRowOf(tx: Database, userId: UserId, date: string) {
  const [row] = await tx
    .select({
      weightKg: weightRecords.weightKg,
      skeletalMuscleKg: weightRecords.skeletalMuscleKg,
      bodyFatPct: weightRecords.bodyFatPct,
      source: weightRecords.source,
    })
    .from(weightRecords)
    .where(and(eq(weightRecords.userId, userId), eq(weightRecords.date, date)));
  return row;
}

/**
 * 사용자가 말한 값 + 저장된 몸 정보 → 저장 본문. 말한 값이 이긴다. 키를 말했으면 출처는 직접(331행: 숫자를 말한 것은 직접 넣은 값),
 * 말하지 않았으면 저장된 키와 그 출처 그대로. 지금 몸무게는 채우지 않는다.
 */
export function mergeBodyProfile(
  changes: Extract<
    BodyActionRequest,
    { type: "update_body_profile" }
  >["changes"],
  existing: ProfileRow | undefined,
  today: string,
): BodyProfileSaveBody {
  const spokenWeeks = goalWeeksOf(changes.goalPeriod, today);
  const heightSpoken = changes.heightCm !== null;
  return {
    birthYear: changes.birthYear ?? existing?.birthYear ?? null,
    sex: changes.sex ?? existing?.sex ?? null,
    heightCm: heightSpoken ? changes.heightCm : (existing?.heightCm ?? null),
    heightSource: heightSpoken ? "manual" : (existing?.heightSource ?? null),
    weightKg: changes.weightKg,
    skeletalMuscleKg: changes.skeletalMuscleKg,
    bmrKcal: changes.bmrKcal ?? existing?.bmrKcal ?? null,
    bmrMeasuredOn: changes.bmrMeasuredOn ?? existing?.bmrMeasuredOn ?? null,
    activity: changes.activity ?? existing?.activity ?? null,
    strengthTraining:
      changes.strengthTraining ?? existing?.strengthTraining ?? null,
    goalKind: changes.goalKind ?? existing?.goalKind ?? null,
    goalAmountKg: changes.goalAmountKg ?? existing?.goalAmountKg ?? null,
    goalWeeks: spokenWeeks ?? existing?.goalWeeks ?? null,
  };
}

/** 하려는 일을 지금 상태(tx)로 정한다. 하루 기준은 앞 줄을 미리 돌린 상태에서 계산한다. */
export async function resolveBodyRequest(
  tx: Database,
  userId: UserId,
  request: BodyActionRequest,
  today: string,
): Promise<Resolved> {
  switch (request.type) {
    case "update_body_profile": {
      const input = mergeBodyProfile(
        request.changes,
        await profileRowOf(tx, userId),
        today,
      );
      const parsed = parseBodyProfileInput(input, today);
      if (!parsed.ok) {
        return {
          ok: false,
          outcome: {
            ok: false,
            reason: "invalid_input",
            errors: parsed.errors,
          },
        };
      }
      return { ok: true, action: { type: "save_body_profile", input } };
    }
    case "record_weight": {
      const parsed = parseWeightRecordInput(
        request.date,
        {
          weightKg: request.weightKg,
          skeletalMuscleKg: request.skeletalMuscleKg,
        },
        today,
      );
      if (!parsed.ok) {
        return {
          ok: false,
          outcome: {
            ok: false,
            reason: "invalid_input",
            errors: parsed.errors,
          },
        };
      }
      // 골격근량을 말하지 않았으면 그날 직접 줄의 값을 그대로 둔다(건강 앱 줄에는 골격근량이 없다)
      const kept =
        request.skeletalMuscleKg === null
          ? ((await weightRowOf(tx, userId, request.date))?.skeletalMuscleKg ??
            null)
          : request.skeletalMuscleKg;
      return {
        ok: true,
        action: {
          type: "record_weight",
          date: request.date,
          weightKg: request.weightKg,
          skeletalMuscleKg: kept,
        },
      };
    }
    case "recalculate_daily_standard": {
      const recommendation = await getBodyRecommendation(userId, today, tx);
      if (!recommendation.ok) {
        if (recommendation.reason === "age_out_of_range") {
          return {
            ok: false,
            outcome: {
              ok: false,
              reason: "age_out_of_range",
              currentValues: [{ field: "age", value: recommendation.age }],
            },
          };
        }
        return {
          ok: false,
          outcome: { ok: false, reason: recommendation.reason },
        };
      }
      const { view } = recommendation;
      if (view.staleWeight !== null) {
        return { ok: false, outcome: { ok: false, reason: "stale_weight" } };
      }
      if (!view.savable) {
        return {
          ok: false,
          outcome: { ok: false, reason: "recommendation_out_of_range" },
        };
      }
      const current = await getSettings(userId, tx);
      if (
        current.dailyKcal === view.kcal &&
        current.dailyProteinG === view.proteinG
      ) {
        const currentValues: CurrentValue[] = [
          { field: "dailyKcal", value: current.dailyKcal },
          { field: "dailyProteinG", value: current.dailyProteinG },
        ];
        return {
          ok: false,
          outcome: { ok: false, reason: "already_set", currentValues },
        };
      }
      return {
        ok: true,
        action: {
          type: "apply_daily_standard",
          kcal: view.kcal,
          proteinG: view.proteinG,
        },
      };
    }
  }
}

/** 그 줄이 건드리는 지금 값 (미리 보기의 바뀐 값·적용의 기준). 한 단계 깊이의 값만 둔다(diffFields가 칸마다 비교). */
export async function loadBodyState(
  tx: Database,
  userId: UserId,
  action: BodyAction,
  today: string,
): Promise<Record<string, Value>> {
  switch (action.type) {
    case "save_body_profile": {
      const row = await profileRowOf(tx, userId);
      const weight = await weightRowOf(tx, userId, today);
      return {
        birthYear: row?.birthYear ?? null,
        sex: row?.sex ?? null,
        heightCm: row?.heightCm ?? null,
        heightSource: row?.heightSource ?? null,
        activity: row?.activity ?? null,
        strengthTraining: row?.strengthTraining ?? null,
        goalKind: row?.goalKind ?? null,
        goalAmountKg: row?.goalAmountKg ?? null,
        goalWeeks: row?.goalWeeks ?? null,
        goalSetOn: row?.goalSetOn ?? null,
        goalTargetWeightKg: row?.goalTargetWeightKg ?? null,
        goalTargetDate: row?.goalTargetDate ?? null,
        bmrKcal: row?.bmrKcal ?? null,
        bmrMeasuredOn: row?.bmrMeasuredOn ?? null,
        weightKg: weight?.weightKg ?? null,
        skeletalMuscleKg: weight?.skeletalMuscleKg ?? null,
        weightSource: weight?.source ?? null,
      };
    }
    case "record_weight": {
      const weight = await weightRowOf(tx, userId, action.date);
      return {
        weightKg: weight?.weightKg ?? null,
        skeletalMuscleKg: weight?.skeletalMuscleKg ?? null,
        bodyFatPct: weight?.bodyFatPct ?? null,
        source: weight?.source ?? null,
      };
    }
    case "apply_daily_standard": {
      const current = await getSettings(userId, tx);
      return {
        dailyKcal: current.dailyKcal,
        dailyProteinG: current.dailyProteinG,
      };
    }
  }
}

/** 몸 정보 줄을 기존 쓰기 함수로 돌린다. tx는 바깥 트랜잭션(미리 보기면 되돌리고, 적용이면 커밋). */
export async function runBodyAction(
  tx: Database,
  userId: UserId,
  action: BodyAction,
  today: string,
): Promise<BodyActionOutcome> {
  switch (action.type) {
    case "save_body_profile":
      return saveBodyProfile(userId, action.input, today, tx);
    case "record_weight":
      return saveWeightRecord(
        userId,
        action.date,
        {
          weightKg: action.weightKg,
          skeletalMuscleKg: action.skeletalMuscleKg,
        },
        today,
        tx,
      );
    case "apply_daily_standard": {
      const recommendation = await getBodyRecommendation(userId, today, tx);
      const applied = await applyBodyRecommendation(
        userId,
        { kcal: action.kcal, proteinG: action.proteinG },
        today,
        tx,
      );
      if (!applied.ok) {
        // 바뀐 추천(view)은 싣지 않는다: 적용 거절은 사유만 쓰고, 미리 보기에서는 같은 상태라 오지 않는다
        if (applied.reason === "age_out_of_range") {
          return {
            ok: false,
            reason: "age_out_of_range",
            currentValues: [{ field: "age", value: applied.age }],
          };
        }
        return { ok: false, reason: applied.reason };
      }
      if (!recommendation.ok) {
        throw new Error("저장된 하루 기준인데 추천을 낼 수 없었다");
      }
      const { view } = recommendation;
      const profile = await profileRowOf(tx, userId);
      return {
        ok: true,
        standard: {
          bmrSource: view.bmr.source,
          // 몸 정보 화면 추천과 같은 값 (B3-66). AI에게 가는 aiViewOfBodyLine에는 넣지 않는다
          bmrKcal: view.bmr.kcal,
          warnings: view.warnings,
          goalReached: view.goalReached,
          remeasureBmr: view.remeasureBmr,
          disclaimer: view.disclaimer,
          numbersShownToUserOnly:
            view.currentWeight.source === "health" ||
            (view.bmr.source === "calculated" &&
              profile?.heightSource === "health"),
        },
      };
    }
  }
}

/**
 * AI에게 보여도 되는 몸 정보 줄 (도구 결과와 다음 턴의 "보인 것", api-v3 8.8, 팀 기본값 9).
 * - 몸 정보 저장: 종류만 (합친 본문에는 저장된 건강 앱 키가 있을 수 있다. 사용자가 말한 값은 AI가 이미 안다)
 * - 몸무게 기록: 그대로 (사용자가 말한 날짜·몸무게, 골격근량은 직접 값만)
 * - 하루 기준: 건강 앱 출처 값으로 계산했으면 숫자 없이 numbersShownToUserOnly, 아니면 계산한 칼로리·단백질과 경고
 * 정해지지 않은 줄(거절)은 부르는 쪽이 사유만 돌려준다.
 */
export function aiViewOfBodyLine(
  preview: Pick<AssistantActionPreview, "action" | "outcome">,
): Record<string, unknown> {
  const { action, outcome } = preview;
  if (!isBodyAction(action)) throw new Error("몸 정보 줄이 아니다");
  switch (action.type) {
    case "save_body_profile":
      return { type: action.type };
    case "record_weight":
      return { ...action };
    case "apply_daily_standard": {
      const standard =
        outcome.ok && "standard" in outcome ? outcome.standard : null;
      if (standard === null || standard.numbersShownToUserOnly) {
        return { type: action.type, numbersShownToUserOnly: true };
      }
      return {
        type: action.type,
        kcal: action.kcal,
        proteinG: action.proteinG,
        warnings: standard.warnings,
        goalReached: standard.goalReached,
      };
    }
  }
}
