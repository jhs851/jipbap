import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { exportBackup, restoreBackup } from "../db/backup/backup-data.ts";
import {
  authUsers,
  bodyProfiles,
  deletedAccounts,
  personalDataErasures,
  weightRecords,
} from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import {
  insertApprovedUser,
  insertDefaultSettings,
} from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { addDays } from "../domain/date.ts";

// B3-46 건강 앱 값 받기 (서버). 설계: docs/api-v3.md 8.5·8.6·8.15, 묶음 나 팀 기본값 8, 8장 N1 ③.
// 첫 ① 문구 버전은 B3-47에서 넣는다. 여기서는 버전 모듈을 바꿔 끼워 "v1"을 받게 한다(B3-40·41 테스트와 같은 방법).
// 줄 검사의 자세한 경계는 domain/health-records-input.b3-46.test.ts, 주소·세션·AI로 가지 않음(7번)은 app/api/weight-records/health/health.b3-46.test.ts.

const versions = vi.hoisted(() => ({ storage: ["v1"] as string[] }));
vi.mock("../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: versions.storage,
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

const { agreeToBodyStorageConsent, withdrawBodyStorageConsent } = await import(
  "./body-consent.ts"
);
const {
  listWeightRecords,
  saveBodyProfile,
  saveWeightRecord,
  getBodyProfileView,
} = await import("./body-profile.ts");
const { getBodyRecommendation } = await import("./body-recommendation.ts");
const { saveHealthRecords } = await import("./health-records.ts");
const { deleteAccount } = await import("./account-deletion.ts");

const X = "health-x" as UserId;
const Y = "health-y" as UserId;
const TODAY = "2026-12-07";
const T0 = new Date("2026-12-07T03:00:00.000Z");
const later = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  versions.storage.splice(0, versions.storage.length, "v1");
  await test.db.delete(personalDataErasures);
  // 계정 삭제 테스트가 남긴 지운 계정 번호: 남으면 뒤의 복원 테스트가 X를 다시 지운다
  await test.db.delete(deletedAccounts);
  await test.db.delete(authUsers);
  for (const user of [X, Y]) {
    await insertApprovedUser(test.db, user);
    await insertDefaultSettings(test.db, user);
  }
  await agreeToBodyStorageConsent(X, "v1", test.db, T0);
});

const send = (
  rows: readonly unknown[],
  options: { user?: UserId; now?: Date } = {},
) =>
  saveHealthRecords(options.user ?? X, rows, TODAY, test.db, options.now ?? T0);

const list = (user: UserId = X) => listWeightRecords(user, test.db);

async function rowsOf(user: UserId = X) {
  return test.db
    .select()
    .from(weightRecords)
    .where(eq(weightRecords.userId, user))
    .orderBy(weightRecords.date);
}

const health = (
  date: string,
  weightKg: number | null,
  bodyFatPct: number | null,
) => ({
  date,
  weightKg,
  skeletalMuscleKg: null,
  bodyFatPct,
  source: "health",
});

describe("B3-46 1번: 날짜마다 하나씩 출처 건강 앱으로 저장, 같은 줄을 두 번 보내도 줄이 늘지 않는다", () => {
  it("몸무게·체지방률을 날짜와 함께 보내면 날짜마다 한 줄", async () => {
    expect(
      await send([
        { date: "2026-12-05", weightKg: 73.4, bodyFatPct: 21.7 },
        { date: "2026-12-06", weightKg: 73.1 },
        { date: "2026-12-07", bodyFatPct: 21.5 },
      ]),
    ).toEqual({ ok: true, saved: 3, unchanged: 0, skipped: 0 });
    expect(await list()).toEqual([
      health("2026-12-07", null, 21.5),
      health("2026-12-06", 73.1, null),
      health("2026-12-05", 73.4, 21.7),
    ]);
  });

  it("같은 묶음을 다시 보내면 unchanged이고 줄 수·updated_at이 그대로다", async () => {
    const rows = [
      { date: "2026-12-05", weightKg: 73.4, bodyFatPct: 21.7 },
      { date: "2026-12-06", weightKg: 73.1 },
    ];
    await send(rows, { now: T0 });
    expect(await send(rows, { now: later(30) })).toEqual({
      ok: true,
      saved: 0,
      unchanged: 2,
      skipped: 0,
    });
    const stored = await rowsOf();
    expect(stored).toHaveLength(2);
    expect(stored.map((row) => row.updatedAt)).toEqual([T0, T0]);
  });

  it("같은 날 건강 앱 값이 바뀌면 그 줄을 고친다(saved). 온 칸만 바꾸고 빠진 칸은 그대로 둔다", async () => {
    await send([{ date: "2026-12-06", weightKg: 73.1 }], { now: T0 });
    // 그날 저녁 체지방률만 새로 읽힘 → 몸무게는 그대로
    expect(
      await send([{ date: "2026-12-06", bodyFatPct: 21.9 }], {
        now: later(10),
      }),
    ).toEqual({ ok: true, saved: 1, unchanged: 0, skipped: 0 });
    // 같은 날 더 늦게 잰 몸무게 → 몸무게만 바뀜
    expect(
      await send([{ date: "2026-12-06", weightKg: 72.9 }], {
        now: later(20),
      }),
    ).toEqual({ ok: true, saved: 1, unchanged: 0, skipped: 0 });
    const [row] = await rowsOf();
    expect(row).toMatchObject({
      weightKg: 72.9,
      bodyFatPct: 21.9,
      source: "health",
      updatedAt: later(20),
    });
  });

  it("빈 묶음은 아무것도 쓰지 않고 0·0·0", async () => {
    expect(await send([])).toEqual({
      ok: true,
      saved: 0,
      unchanged: 0,
      skipped: 0,
    });
    expect(await rowsOf()).toHaveLength(0);
  });
});

describe("B3-46 2번: 같은 날은 직접이 이긴다 (8장 N1 ③)", () => {
  it("직접 기록이 있는 날의 건강 앱 값은 그 날을 바꾸지 않는다(unchanged). 다른 날은 저장된다", async () => {
    await saveWeightRecord(
      X,
      "2026-12-06",
      { weightKg: 72.4, skeletalMuscleKg: 33 },
      TODAY,
      test.db,
      T0,
    );
    expect(
      await send(
        [
          { date: "2026-12-06", weightKg: 73.1, bodyFatPct: 21.7 },
          { date: "2026-12-05", weightKg: 73.4 },
        ],
        { now: later(10) },
      ),
    ).toEqual({ ok: true, saved: 1, unchanged: 1, skipped: 0 });
    const [day5, day6] = await rowsOf();
    expect(day6).toMatchObject({
      weightKg: 72.4,
      skeletalMuscleKg: 33,
      bodyFatPct: null,
      source: "manual",
      updatedAt: T0,
    });
    expect(day5).toMatchObject({ weightKg: 73.4, source: "health" });
  });

  it("건강 앱 값만 있는 날에 직접 넣으면 직접으로 바뀌고(체지방률 지움), 그 뒤 건강 앱 값을 다시 보내도 직접 그대로다", async () => {
    const rows = [{ date: "2026-12-06", weightKg: 73.1, bodyFatPct: 21.7 }];
    await send(rows, { now: T0 });
    await saveWeightRecord(
      X,
      "2026-12-06",
      { weightKg: 72.4 },
      TODAY,
      test.db,
      later(10),
    );
    expect(await send(rows, { now: later(20) })).toEqual({
      ok: true,
      saved: 0,
      unchanged: 1,
      skipped: 0,
    });
    expect(await list()).toEqual([
      {
        date: "2026-12-06",
        weightKg: 72.4,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
  });

  it("몸 정보 저장(그날 직접 기록)도 같다: 오늘 건강 앱 줄 → 몸 정보 저장으로 직접 → 다시 보내도 직접", async () => {
    await send([{ date: TODAY, weightKg: 73.6, bodyFatPct: 21.7 }]);
    await saveBodyProfile(
      X,
      {
        birthYear: 1991,
        sex: "male",
        heightCm: 175,
        weightKg: 75,
        activity: "sedentary",
        strengthTraining: true,
        goalKind: "maintain",
      },
      TODAY,
      test.db,
      later(5),
    );
    await send([{ date: TODAY, weightKg: 73.6, bodyFatPct: 21.7 }], {
      now: later(10),
    });
    expect(await list()).toEqual([
      {
        date: TODAY,
        weightKg: 75,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
  });
});

describe("B3-46 3번: 범위 밖 줄만 건너뛰고 나머지는 저장, 소수 둘째 자리는 반올림해 저장", () => {
  it("25.0 kg이 섞인 묶음 → 그 줄만 skipped, 74.84 → 74.8로 저장", async () => {
    expect(
      await send([
        { date: "2026-12-04", weightKg: 25 },
        { date: "2026-12-05", weightKg: 74.84 },
        { date: "2026-12-06", weightKg: 73.1, bodyFatPct: 18.25 },
      ]),
    ).toEqual({ ok: true, saved: 2, unchanged: 0, skipped: 1 });
    expect(await list()).toEqual([
      health("2026-12-06", 73.1, 18.3),
      health("2026-12-05", 74.8, null),
    ]);
  });

  it("이미 74.8이 있는 날에 74.84를 다시 보내면 반올림해 같은 값이라 unchanged", async () => {
    await send([{ date: "2026-12-05", weightKg: 74.8 }]);
    expect(await send([{ date: "2026-12-05", weightKg: 74.84 }])).toEqual({
      ok: true,
      saved: 0,
      unchanged: 1,
      skipped: 0,
    });
  });
});

describe("B3-46 4번 (330행): 한 번에 400줄은 저장, 401줄은 too_many_rows이고 아무것도 저장하지 않는다", () => {
  const days = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      date: addDays(TODAY, -index),
      weightKg: 70 + (index % 10) / 10,
    }));

  it("400줄 (오늘부터 399일 전까지) → saved 400", async () => {
    expect(await send(days(400))).toEqual({
      ok: true,
      saved: 400,
      unchanged: 0,
      skipped: 0,
    });
    expect(await rowsOf()).toHaveLength(400);
  });

  it("401줄 → too_many_rows, 0줄", async () => {
    expect(await send(days(401))).toEqual({
      ok: false,
      reason: "too_many_rows",
    });
    expect(await rowsOf()).toHaveLength(0);
  });
});

describe("B3-46 5번: 체지방률은 기록만 하고 계산에 쓰지 않는다. 키는 받지 않는다", () => {
  const PROFILE = {
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    weightKg: 75,
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "lose",
    goalAmountKg: 5,
    goalWeeks: 13,
  };

  it("체지방률이 있어도 없어도 공식 추천은 같다 (계산 예 가 2,140·150)", async () => {
    await saveBodyProfile(X, PROFILE, TODAY, test.db, T0);
    const before = await getBodyRecommendation(X, TODAY, test.db);
    // 오늘은 직접 줄이라 바뀌지 않으므로, 어제 체지방률만 있는 건강 앱 줄을 더한다
    await send([{ date: "2026-12-06", bodyFatPct: 35 }]);
    const after = await getBodyRecommendation(X, TODAY, test.db);
    expect(after).toEqual(before);
    expect(after).toMatchObject({
      ok: true,
      view: { kcal: 2140, proteinG: 150 },
    });
  });

  it("체지방률만 있는 건강 앱 줄은 지금 몸무게가 되지 않는다", async () => {
    await saveWeightRecord(X, "2026-12-01", { weightKg: 76 }, TODAY, test.db);
    await send([{ date: "2026-12-06", bodyFatPct: 21.7 }]);
    expect((await getBodyProfileView(X, TODAY, test.db)).currentWeight).toEqual(
      {
        date: "2026-12-01",
        weightKg: 76,
        source: "manual",
      },
    );
  });

  it("줄에 키가 와도 몸 정보(키·키 출처)는 바뀌지 않는다", async () => {
    await saveBodyProfile(X, PROFILE, TODAY, test.db, T0);
    await send([{ date: "2026-12-06", weightKg: 74, heightCm: 180 }]);
    const [profile] = await test.db
      .select()
      .from(bodyProfiles)
      .where(eq(bodyProfiles.userId, X));
    expect(profile).toMatchObject({ heightCm: 175, heightSource: "manual" });
  });
});

describe("B3-46 6번: ① 없음이면 거절 (B3-40 1번)", () => {
  it("① 동의한 적 없음(Y) → body_consent_required, 0줄", async () => {
    expect(await send([{ date: TODAY, weightKg: 70 }], { user: Y })).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await rowsOf(Y)).toHaveLength(0);
  });

  it("① 거둠 → 거절", async () => {
    await withdrawBodyStorageConsent(X, test.db, later(1));
    expect(await send([{ date: TODAY, weightKg: 70 }])).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await rowsOf()).toHaveLength(0);
  });

  it("①의 문구 버전이 바뀜(다시 동의 전) → 거절, 있던 줄은 그대로", async () => {
    await send([{ date: "2026-12-06", weightKg: 73.1 }]);
    versions.storage.splice(0, versions.storage.length, "v2");
    expect(await send([{ date: TODAY, weightKg: 70 }])).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await rowsOf()).toHaveLength(1);
  });

  it("① 없음이면 400줄이 넘어도 ① 거절이 먼저다", async () => {
    const many = Array.from({ length: 401 }, () => ({
      date: TODAY,
      weightKg: 70,
    }));
    expect(await send(many, { user: Y })).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
  });
});

describe("B3-46 8번: 사용자마다 따로, 계정 삭제·① 거두기 때 함께 지워진다", () => {
  it("X와 Y가 같은 날짜로 보내도 서로의 줄은 그대로다", async () => {
    await agreeToBodyStorageConsent(Y, "v1", test.db, T0);
    await send([{ date: "2026-12-06", weightKg: 73.1 }]);
    await send([{ date: "2026-12-06", weightKg: 99.8, bodyFatPct: 30 }], {
      user: Y,
    });
    expect(await list()).toEqual([health("2026-12-06", 73.1, null)]);
    expect(await list(Y)).toEqual([health("2026-12-06", 99.8, 30)]);
  });

  it("① 거두기 → 건강 앱 줄도 지운다", async () => {
    await send([{ date: "2026-12-06", weightKg: 73.1, bodyFatPct: 21.7 }]);
    await withdrawBodyStorageConsent(X, test.db, later(1));
    expect(await rowsOf()).toHaveLength(0);
  });

  it("계정 삭제 → 건강 앱 줄도 지운다 (다른 사람 줄은 그대로)", async () => {
    await agreeToBodyStorageConsent(Y, "v1", test.db, T0);
    await send([{ date: "2026-12-06", weightKg: 73.1 }]);
    await send([{ date: "2026-12-06", weightKg: 80 }], { user: Y });
    expect(await deleteAccount(test.db, X)).toBe(true);
    expect(await rowsOf()).toHaveLength(0);
    expect(await rowsOf(Y)).toHaveLength(1);
  });

  it("복원 때 다시 지우기: 거두기 전 백업으로 복원해도 건강 앱 줄이 돌아오지 않는다 (updated_at 기준)", async () => {
    await send([{ date: "2026-12-06", weightKg: 73.1 }], { now: T0 });
    const backup = await exportBackup(test.db, "test");
    await withdrawBodyStorageConsent(X, test.db, later(10));
    const restored = await restoreBackup(test.db, backup);
    expect(restored.reErasedBodyRows).toBe(1);
    expect(await rowsOf()).toHaveLength(0);
  });

  it("다시 동의한 뒤 받은 건강 앱 줄은 다음 복원에서 지우지 않는다", async () => {
    await withdrawBodyStorageConsent(X, test.db, later(10));
    await agreeToBodyStorageConsent(X, "v1", test.db, later(20));
    await send([{ date: "2026-12-06", weightKg: 73.1 }], { now: later(30) });
    const restored = await restoreBackup(
      test.db,
      await exportBackup(test.db, "test"),
    );
    expect(restored.reErasedBodyRows).toBe(0);
    expect(await rowsOf()).toHaveLength(1);
  });
});
