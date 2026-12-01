/**
 * 설정의 일부 항목만 바꿔 넣는다. E2E 준비 함수(db/e2e/prepare.ts)가 "기준 단백질 200 g" 같은 시작 상태를 만드는 데 쓴다.
 * 앱 코드는 쓰지 않는다 (앱의 저장은 data/settings.ts의 saveSettings).
 *
 * 바꾼 뒤의 설정은 설정 화면과 같은 검사(domain/settings-input.ts, L3)를 통과해야 한다.
 * 통과하지 못하면 아무것도 바꾸지 않고 오류를 던진다. 테스트 준비의 실수를 조용히 넘기지 않기 위해서다.
 * 앱이 만들 수 없는 설정(예: 단백질 20 g)으로 화면을 시험하는 일도 막는다.
 */
import { eq } from "drizzle-orm";
import type { UserId } from "../../domain/account.ts";
import type { Settings } from "../../domain/settings.ts";
import { parseSettingsInput } from "../../domain/settings-input.ts";
import type { Database } from "../database.ts";
import { settings } from "../schema.ts";

/** userId의 설정 줄을 바꾼다 (v3 B3-11: 설정은 사람마다 한 줄). */
export async function updateSettings(
  db: Database,
  userId: UserId,
  patch: Partial<Settings>,
): Promise<Settings> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        dailyKcal: settings.dailyKcal,
        dailyProteinG: settings.dailyProteinG,
        cheatWeekday: settings.cheatWeekday,
        cheatSlot: settings.cheatSlot,
      })
      .from(settings)
      .where(eq(settings.userId, userId));
    if (current === undefined) {
      throw new Error("설정 줄이 없다. 시드를 먼저 넣어야 한다.");
    }

    const parsed = parseSettingsInput({ ...current, ...patch });
    if (!parsed.ok) {
      throw new Error(
        `설정 화면에서 저장할 수 없는 값이라 바꾸지 않았다: ${JSON.stringify(parsed.errors)}`,
      );
    }
    await tx
      .update(settings)
      .set(parsed.settings)
      .where(eq(settings.userId, userId));
    return parsed.settings;
  });
}
