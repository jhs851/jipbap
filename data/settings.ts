import "server-only";

/**
 * 설정 읽기와 저장 (B-05). 서버 전용이다. 서버 컴포넌트와 서버 액션에서만 부른다.
 *
 * 설정은 사람마다 한 줄이다 (v3 B3-11: user_id가 기본 키). 모든 함수의 첫 인자는 요청의 주인이다.
 * 기본값은 그 사람의 시드(db/seed/seed-database.ts의 seedUserDefaults, 승인 때 B3-12)가 넣는다.
 * 테스트는 마지막 인자로 메모리 DB를 넘긴다. 앱에서는 인자를 생략하면 실제 DB를 쓴다.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { settings } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  parseCarbFatStandardInput,
  type SaveCarbFatStandardResult,
} from "../domain/carb-fat-standard.ts";
import {
  parseDislikedIngredientsInput,
  type SaveDislikedIngredientsResult,
} from "../domain/disliked-ingredients.ts";
import {
  parseRatingRemindersInput,
  type SaveRatingRemindersResult,
} from "../domain/rating-reminder.ts";
import type { Settings, SettingsView } from "../domain/settings.ts";
import {
  parseSettingsInput,
  type SaveSettingsResult,
} from "../domain/settings-input.ts";

/**
 * 설정을 읽는다. 설정 줄이 없으면(시드를 넣지 않은 DB) 오류를 던진다.
 * 화면에서는 읽기 실패와 같이 오류 화면이 된다.
 */
export async function getSettings(
  userId: UserId,
  db: Database = getDb(),
): Promise<Settings> {
  const [row] = await db
    .select({
      dailyKcal: settings.dailyKcal,
      dailyProteinG: settings.dailyProteinG,
      cheatWeekday: settings.cheatWeekday,
      cheatSlot: settings.cheatSlot,
    })
    .from(settings)
    .where(eq(settings.userId, userId));
  if (row === undefined) {
    throw new Error("설정이 없습니다. pnpm db:seed로 기본값을 넣어 주세요.");
  }
  return row;
}

/**
 * 설정을 저장한다. 입력은 폼에서 온 값 그대로 넘겨도 된다 (숫자 항목은 숫자나 숫자 모양의 글자).
 * 입력이 잘못되면 저장하지 않고 항목별 오류 코드를 돌려준다.
 * 이미 저장된 식단은 건드리지 않는다. 바뀐 설정은 다음 생성부터 쓰인다 (Q11).
 */
export async function saveSettings(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SaveSettingsResult> {
  const parsed = parseSettingsInput(input);
  if (!parsed.ok) {
    return { ok: false, reason: "invalid_input", errors: parsed.errors };
  }

  await db
    .insert(settings)
    .values({ userId, ...parsed.settings })
    .onConflictDoUpdate({ target: settings.userId, set: parsed.settings });
  return { ok: true, settings: parsed.settings };
}

/**
 * 앱용 API의 설정 읽기 (GET /api/settings). v1 네 항목에 싫어하는 재료 문장(B2-12), 탄수·지방 기준(B2-10),
 * 평가 요청 알림(B2-35)을 더한다.
 * 웹 화면과 식단 생성은 지금처럼 getSettings(네 항목)를 쓴다.
 */
export async function getSettingsView(
  userId: UserId,
  db: Database = getDb(),
): Promise<SettingsView> {
  const [row] = await db
    .select({
      dailyKcal: settings.dailyKcal,
      dailyProteinG: settings.dailyProteinG,
      cheatWeekday: settings.cheatWeekday,
      cheatSlot: settings.cheatSlot,
      dislikedIngredients: settings.dislikedIngredients,
      dailyCarbG: settings.dailyCarbG,
      dailyFatG: settings.dailyFatG,
      lunchEnabled: settings.lunchRatingReminderEnabled,
      lunchTime: settings.lunchRatingReminderTime,
      dinnerEnabled: settings.dinnerRatingReminderEnabled,
      dinnerTime: settings.dinnerRatingReminderTime,
    })
    .from(settings)
    .where(eq(settings.userId, userId));
  if (row === undefined) {
    throw new Error("설정이 없습니다. pnpm db:seed로 기본값을 넣어 주세요.");
  }
  const { lunchEnabled, lunchTime, dinnerEnabled, dinnerTime, ...view } = row;
  return {
    ...view,
    ratingReminders: {
      lunch: { enabled: lunchEnabled, time: lunchTime },
      dinner: { enabled: dinnerEnabled, time: dinnerTime },
    },
  };
}

/**
 * 싫어하는 재료 문장을 저장한다 (B2-12 2번). input은 { text }다. 앞뒤 공백을 떼고, 빈 문장도 저장한다.
 * 글자가 아니거나 최대 길이(domain/disliked-ingredients.ts)를 넘으면 저장하지 않고 항목별 오류 코드를 돌려준다.
 * v1 네 항목은 건드리지 않는다. 반대로 saveSettings도 이 문장을 건드리지 않는다 (3번).
 * 설정 줄이 없으면(시드를 넣지 않은 DB) 오류를 던진다. 네 항목의 기본값을 여기서 정하지 않기 위해서다.
 */
export async function saveDislikedIngredients(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SaveDislikedIngredientsResult> {
  const parsed = parseDislikedIngredientsInput(input);
  if (!parsed.ok) return parsed;

  const updated = await db
    .update(settings)
    .set({ dislikedIngredients: parsed.text })
    .where(eq(settings.userId, userId))
    .returning({ userId: settings.userId });
  if (updated.length === 0) {
    throw new Error("설정이 없습니다. pnpm db:seed로 기본값을 넣어 주세요.");
  }
  return { ok: true, dislikedIngredients: parsed.text };
}

/**
 * 하루 탄수화물·지방 기준을 저장한다 (B2-10 3번, v2 Q40). input은 { dailyCarbG, dailyFatG }다.
 * 범위(domain/carb-fat-standard.ts)를 벗어나면 저장하지 않고 항목별 오류 코드를 돌려준다.
 * v1 네 항목과 싫어하는 재료 문장은 건드리지 않는다. 반대로 saveSettings도 이 값을 건드리지 않는다.
 */
export async function saveCarbFatStandard(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SaveCarbFatStandardResult> {
  const parsed = parseCarbFatStandardInput(input);
  if (!parsed.ok) {
    return { ok: false, reason: "invalid_input", errors: parsed.errors };
  }

  const updated = await db
    .update(settings)
    .set(parsed.standard)
    .where(eq(settings.userId, userId))
    .returning({ userId: settings.userId });
  if (updated.length === 0) {
    throw new Error("설정이 없습니다. pnpm db:seed로 기본값을 넣어 주세요.");
  }
  return { ok: true, ...parsed.standard };
}

/**
 * 끼니 뒤 평가 요청 알림의 켜짐과 시각을 저장한다 (B2-35, v2 Q39 B). input은 { lunch: { enabled, time }, dinner: { enabled, time } }다.
 * 30분 단위, 점심 11:00 ~ 16:00, 저녁 18:00 ~ 23:30이 아니면 저장하지 않고 항목별 오류 코드를 돌려준다 (domain/rating-reminder.ts).
 * v1 네 항목, 싫어하는 재료 문장, 탄수·지방 기준은 건드리지 않는다. 반대로 그 저장들도 이 값을 건드리지 않는다 (5번).
 */
export async function saveRatingReminders(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SaveRatingRemindersResult> {
  const parsed = parseRatingRemindersInput(input);
  if (!parsed.ok) {
    return { ok: false, reason: "invalid_input", errors: parsed.errors };
  }
  const { lunch, dinner } = parsed.ratingReminders;
  const updated = await db
    .update(settings)
    .set({
      lunchRatingReminderEnabled: lunch.enabled,
      lunchRatingReminderTime: lunch.time,
      dinnerRatingReminderEnabled: dinner.enabled,
      dinnerRatingReminderTime: dinner.time,
    })
    .where(eq(settings.userId, userId))
    .returning({ userId: settings.userId });
  if (updated.length === 0) {
    throw new Error("설정이 없습니다. pnpm db:seed로 기본값을 넣어 주세요.");
  }
  return { ok: true, ratingReminders: parsed.ratingReminders };
}
