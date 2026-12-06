import "server-only";

/**
 * 공식 추천·다시 계산과 그 저장 (v3 묶음 나 B3-43, docs/api-v3.md 8.5·8.6·8.13).
 *
 * - 추천과 다시 계산은 같은 함수다: 저장된 몸 정보 + 지금 몸무게(가장 최근 몸무게 기록, 건강 앱 출처도 씀) + 오늘로 계산한다.
 *   숫자는 계산 함수(domain/daily-standard.ts) 하나만 낸다. AI를 부르지 않는다 — AI가 꺼진 사람도 똑같이 쓴다(319행).
 * - 읽기는 몸 정보 읽기(getBodyProfileView)와 같은 규칙이다: 거두지 않은 ①이 없으면 몸 정보가 없어 no_body_profile.
 *   다시 동의 전(버전이 목록 밖)이면 저장된 것으로 계산한다. 추천 자체는 아무것도 저장하지 않는다(B3-43 1번).
 * - 저장은 화면에 보인 값을 받아 서버가 다시 계산해 같을 때만 하루 기준(설정의 하루 칼로리·단백질)에 쓴다.
 *   하루 기준 쓰기는 설정 저장(saveSettings)을 그대로 거친다 — 치팅 칸은 지금 값 그대로(B3-43 2번). 식단은 건드리지 않는다.
 * - 저장은 한 트랜잭션에서 몸 정보 쓰기 잠금(lockBodyWrites)을 잡고 계산한다: 같은 사람의 몸무게 넣기와 엇갈려 옛 몸무게로 저장되지 않는다.
 * - 테스트는 db를 넘긴다. 앱의 주소는 today를 getTodayForApi로 구해 넘긴다.
 */
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import type { UserId } from "../domain/account.ts";
import {
  type ApplyBodyRecommendationResult,
  BODY_RECOMMENDATION_DISCLAIMER,
  type BodyRecommendationApplyInput,
  type BodyRecommendationResult,
  dailyStandardInputOf,
} from "../domain/body-recommendation.ts";
import { recommendDailyStandard } from "../domain/daily-standard.ts";
import { lockBodyWrites } from "./body-consent.ts";
import { getBodyProfileView } from "./body-profile.ts";
import { getSettings, saveSettings } from "./settings.ts";

/** `GET /api/body-profile/recommendation` (B3-43 1·3·5·6·7번). 아무것도 저장하지 않는다. */
export async function getBodyRecommendation(
  userId: UserId,
  today: string,
  db: Database = getDb(),
): Promise<BodyRecommendationResult> {
  const { profile, currentWeight, staleWeight } = await getBodyProfileView(
    userId,
    today,
    db,
  );
  if (profile === null) return { ok: false, reason: "no_body_profile" };
  if (currentWeight === null) return { ok: false, reason: "no_current_weight" };
  const result = recommendDailyStandard(
    dailyStandardInputOf(profile, currentWeight.weightKg, today),
  );
  if (!result.ok) return result;
  const { ok: _ok, ...numbers } = result;
  return {
    ok: true,
    view: {
      ...numbers,
      currentWeight,
      staleWeight,
      disclaimer: BODY_RECOMMENDATION_DISCLAIMER,
    },
  };
}

/**
 * `POST /api/body-profile/recommendation/apply` (B3-43 2·3·4번). 확인 순서: 추천을 낼 수 있나 → 보낸 값이 지금 계산과 같나
 * (다르면 recommendation_changed + 새 추천) → 저장 불가 아닌가(recommendation_out_of_range) → 하루 기준에 저장.
 * 계산 경고가 있어도 저장한다(확인은 화면이 받는다, 2.5 ③).
 */
export async function applyBodyRecommendation(
  userId: UserId,
  input: BodyRecommendationApplyInput,
  today: string,
  db: Database = getDb(),
): Promise<ApplyBodyRecommendationResult> {
  return db.transaction(async (tx): Promise<ApplyBodyRecommendationResult> => {
    await lockBodyWrites(tx, userId);
    const recommendation = await getBodyRecommendation(userId, today, tx);
    if (!recommendation.ok) return recommendation;
    const { view } = recommendation;
    if (view.kcal !== input.kcal || view.proteinG !== input.proteinG) {
      return { ok: false, reason: "recommendation_changed", view };
    }
    if (!view.savable) {
      return { ok: false, reason: "recommendation_out_of_range" };
    }
    const current = await getSettings(userId, tx);
    const saved = await saveSettings(
      userId,
      {
        dailyKcal: view.kcal,
        dailyProteinG: view.proteinG,
        cheatWeekday: current.cheatWeekday,
        cheatSlot: current.cheatSlot,
      },
      tx,
    );
    // savable은 설정 검사와 같은 범위(SETTINGS_LIMITS)로 판단하므로 여기 오지 않는다. 오면 계산과 설정 검사가 어긋난 것이다.
    if (!saved.ok) {
      throw new Error("저장 가능한 추천이 설정 검사에 걸렸다");
    }
    return { ok: true };
  });
}
