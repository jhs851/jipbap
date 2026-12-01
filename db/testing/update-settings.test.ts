import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { settings } from "../schema.ts";
import { SEED_SETTINGS } from "../seed/settings.ts";
import { createTestDatabase, type TestDatabase } from "./test-database.ts";
import { seedTestOwner, TEST_OWNER } from "./test-owner.ts";
import { updateSettings } from "./update-settings.ts";

// E2E 준비 함수 updateE2eSettings(db/e2e/prepare.ts)가 쓰는 설정 바꾸기. 메모리 DB(PGlite)에서 검사한다.

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await seedTestOwner(test.db);
});

beforeEach(async () => {
  await test.db.update(settings).set(SEED_SETTINGS);
});

afterAll(async () => {
  await test.close();
});

async function stored() {
  return test.db
    .select({
      dailyKcal: settings.dailyKcal,
      dailyProteinG: settings.dailyProteinG,
      cheatWeekday: settings.cheatWeekday,
      cheatSlot: settings.cheatSlot,
    })
    .from(settings);
}

describe("updateSettings: 설정의 일부 항목만 바꾼다", () => {
  it("기준 단백질만 200 g으로 바꾸면 나머지는 기본값 그대로다", async () => {
    const result = await updateSettings(test.db, TEST_OWNER, {
      dailyProteinG: 200,
    });
    const expected = { ...SEED_SETTINGS, dailyProteinG: 200 };
    expect(result).toEqual(expected);
    expect(await stored()).toEqual([expected]);
  });

  it("여러 항목을 한 번에 바꿀 수 있다 (칼로리 2,000, 치팅 토요일 저녁)", async () => {
    await updateSettings(test.db, TEST_OWNER, {
      dailyKcal: 2000,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
    });
    expect(await stored()).toEqual([
      {
        dailyKcal: 2000,
        dailyProteinG: 165,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      },
    ]);
  });

  it("설정 화면에서 저장할 수 없는 값(범위 밖)이면 오류를 던지고 아무것도 바꾸지 않는다", async () => {
    await expect(
      updateSettings(test.db, TEST_OWNER, {
        dailyKcal: 2000,
        dailyProteinG: 20,
      }),
    ).rejects.toThrow("dailyProteinG");
    expect(await stored()).toEqual([SEED_SETTINGS]);
  });
});
