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
  deletedAccounts,
  deletedWeightDates,
  personalDataErasures,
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

// B3-65 지운 건강 앱 날짜가 되살아나지 않게 (C-18). 설계: docs/api-v3.md 8.15 "지운 날", design-v3 56.3.
// ① 문구 버전은 B3-46 테스트와 같이 바꿔 끼운다("v1").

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
  deleteWeightRecord,
  listWeightRecords,
  saveBodyProfile,
  saveWeightRecord,
} = await import("./body-profile.ts");
const { saveHealthRecords } = await import("./health-records.ts");
const { deleteAccount } = await import("./account-deletion.ts");

const X = "deleted-day-x" as UserId;
const Y = "deleted-day-y" as UserId;
const TODAY = "2026-12-07";
const DAY = "2026-12-05";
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
  await test.db.delete(deletedAccounts);
  await test.db.delete(authUsers);
  for (const user of [X, Y]) {
    await insertApprovedUser(test.db, user);
    await insertDefaultSettings(test.db, user);
    await agreeToBodyStorageConsent(user, "v1", test.db, T0);
  }
});

const send = (rows: readonly unknown[], user: UserId = X, now: Date = T0) =>
  saveHealthRecords(user, rows, TODAY, test.db, now);

const markersOf = async (user: UserId) =>
  (
    await test.db
      .select({ date: deletedWeightDates.date })
      .from(deletedWeightDates)
      .where(eq(deletedWeightDates.userId, user))
  )
    .map((row) => row.date)
    .sort();

const datesOf = async (user: UserId) =>
  (await listWeightRecords(user, test.db)).map((row) => row.date);

/** 오늘부터 365일 (다른 아이폰 첫 연결과 같은 묶음). 날짜마다 몸무게 70.0~ */
const yearOfRows = () =>
  Array.from({ length: 365 }, (_, index) => ({
    date: addDays(TODAY, -index),
    weightKg: 70 + (index % 10) / 10,
  }));

describe("B3-65 1번: 지운 날의 건강 앱 줄은 다시 생기지 않는다", () => {
  it("건강 앱 줄을 지운 뒤 같은 날짜가 다시 오면 저장하지 않고 unchanged로 센다", async () => {
    await send([{ date: DAY, weightKg: 73.4, bodyFatPct: 21.7 }]);
    expect(await deleteWeightRecord(X, DAY, test.db, later(1))).toEqual({
      ok: true,
    });
    expect(await markersOf(X)).toEqual([DAY]);

    const result = await send(
      [
        { date: DAY, weightKg: 73.4, bodyFatPct: 21.7 },
        { date: "2026-12-06", weightKg: 73.2 },
      ],
      X,
      later(2),
    );
    // 응답 모양은 그대로다(빌드 8). 지운 날은 skipped("범위를 벗어난 n일치")가 아니라 unchanged
    expect(result).toEqual({ ok: true, saved: 1, unchanged: 1, skipped: 0 });
    expect(await datesOf(X)).toEqual(["2026-12-06"]);
  });

  it("다른 아이폰 첫 연결(365일 한 번에)에도 지운 날만 빠진다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));

    const result = await send(yearOfRows(), X, later(2));
    expect(result).toEqual({ ok: true, saved: 364, unchanged: 1, skipped: 0 });
    const dates = await datesOf(X);
    expect(dates).toHaveLength(364);
    expect(dates).not.toContain(DAY);
  });

  it("체지방률만 온 줄도 지운 날이면 저장하지 않는다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    expect(await send([{ date: DAY, bodyFatPct: 20.1 }], X, later(2))).toEqual({
      ok: true,
      saved: 0,
      unchanged: 1,
      skipped: 0,
    });
    expect(await datesOf(X)).toEqual([]);
  });

  it("직접 넣은 줄을 지워도 그 날을 막는다 (design-v3 56.3, 출처와 상관없음)", async () => {
    await saveWeightRecord(X, DAY, { weightKg: 74 }, TODAY, test.db, T0);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    expect(await markersOf(X)).toEqual([DAY]);
    expect(await send([{ date: DAY, weightKg: 73.4 }], X, later(2))).toEqual({
      ok: true,
      saved: 0,
      unchanged: 1,
      skipped: 0,
    });
    expect(await datesOf(X)).toEqual([]);
  });

  it("줄이 없는 날을 지우면(없어도 ok) 표시를 남기지 않고, 그 날의 건강 앱 값은 저장된다", async () => {
    expect(await deleteWeightRecord(X, DAY, test.db, later(1))).toEqual({
      ok: true,
    });
    expect(await markersOf(X)).toEqual([]);
    expect(await send([{ date: DAY, weightKg: 73.4 }])).toEqual({
      ok: true,
      saved: 1,
      unchanged: 0,
      skipped: 0,
    });
  });

  it("틀린 줄은 지운 날이어도 지금처럼 skipped다 (검사가 먼저)", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    expect(await send([{ date: DAY, weightKg: 25 }], X, later(2))).toEqual({
      ok: true,
      saved: 0,
      unchanged: 0,
      skipped: 1,
    });
  });
});

describe("B3-65 2번: 지운 날에 직접 넣으면 저장되고 표시가 풀린다 (★ 팀 기본값 3)", () => {
  it("몸무게 넣기(PUT, 대화의 몸무게 기록 줄도 같은 함수)", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));

    expect(
      await saveWeightRecord(X, DAY, { weightKg: 74.1 }, TODAY, test.db, T0),
    ).toEqual({ ok: true });
    expect(await markersOf(X)).toEqual([]);
    expect(await listWeightRecords(X, test.db)).toEqual([
      {
        date: DAY,
        weightKg: 74.1,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
    // 그 뒤 그 날을 다시 지우면 다시 막는다
    await deleteWeightRecord(X, DAY, test.db, later(3));
    expect(await markersOf(X)).toEqual([DAY]);
  });

  it("직접 넣은 뒤 지운 날을 표시가 풀린 채로 두면, 직접 줄을 지울 때까지 건강 앱 값은 그 줄을 바꾸지 않는다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    await saveWeightRecord(X, DAY, { weightKg: 74.1 }, TODAY, test.db, T0);
    expect(await send([{ date: DAY, weightKg: 73.4 }], X, later(2))).toEqual({
      ok: true,
      saved: 0,
      unchanged: 1,
      skipped: 0,
    });
  });

  it("몸 정보 저장(그날 몸무게를 직접으로 씀)도 오늘의 표시를 푼다", async () => {
    await send([{ date: TODAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, TODAY, test.db, later(1));
    expect(await markersOf(X)).toEqual([TODAY]);
    expect(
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
        later(2),
      ),
    ).toEqual({ ok: true });
    expect(await markersOf(X)).toEqual([]);
  });

  it("칸 오류로 저장하지 않았으면 표시도 그대로다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    const result = await saveWeightRecord(
      X,
      DAY,
      { weightKg: 25 },
      TODAY,
      test.db,
      T0,
    );
    expect(result).toMatchObject({ ok: false, reason: "invalid_input" });
    expect(await markersOf(X)).toEqual([DAY]);
  });
});

describe("B3-65 3번: ① 거두기·계정 삭제·두 사용자", () => {
  it("① 거두기는 지운 날 표시도 지운다. 다시 동의하면 그 날의 건강 앱 값이 다시 들어온다 (design-v3 51.5)", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    await withdrawBodyStorageConsent(X, test.db, later(2));
    expect(await markersOf(X)).toEqual([]);

    await agreeToBodyStorageConsent(X, "v1", test.db, later(3));
    expect(await send([{ date: DAY, weightKg: 73.4 }], X, later(4))).toEqual({
      ok: true,
      saved: 1,
      unchanged: 0,
      skipped: 0,
    });
  });

  it("계정 삭제는 표시도 함께 지운다(외래 키). Y의 표시는 그대로다", async () => {
    for (const user of [X, Y]) {
      await send([{ date: DAY, weightKg: 73.4 }], user);
      await deleteWeightRecord(user, DAY, test.db, later(1));
    }
    expect(await deleteAccount(test.db, X)).toBe(true);
    expect(await markersOf(X)).toEqual([]);
    expect(await markersOf(Y)).toEqual([DAY]);
  });

  it("X가 지운 날은 Y의 건강 앱 저장에 영향이 없다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }], X);
    await deleteWeightRecord(X, DAY, test.db, later(1));

    expect(await send([{ date: DAY, weightKg: 68.2 }], Y, later(2))).toEqual({
      ok: true,
      saved: 1,
      unchanged: 0,
      skipped: 0,
    });
    expect(await datesOf(Y)).toEqual([DAY]);
    expect(await markersOf(Y)).toEqual([]);
    // Y가 같은 날을 직접 넣어도 X의 표시는 그대로다
    await saveWeightRecord(Y, DAY, { weightKg: 68 }, TODAY, test.db, T0);
    expect(await markersOf(X)).toEqual([DAY]);
  });

  it("Y가 그 날을 지워도 X의 줄·표시와 상관없다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }], X);
    await send([{ date: DAY, weightKg: 68.2 }], Y);
    await deleteWeightRecord(Y, DAY, test.db, later(1));
    expect(await datesOf(X)).toEqual([DAY]);
    expect(await markersOf(X)).toEqual([]);
  });
});

describe("B3-65 5번: 백업과 복원", () => {
  it("표시는 백업에 들고 복원하면 돌아온다", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    const backup = await exportBackup(test.db, "test", later(2));
    expect(backup.manifest.rowCounts.deleted_weight_dates).toBe(1);

    await saveWeightRecord(X, DAY, { weightKg: 74 }, TODAY, test.db, later(3));
    expect(await markersOf(X)).toEqual([]);
    await restoreBackup(test.db, backup);
    expect(await markersOf(X)).toEqual([DAY]);
  });

  it("백업 뒤 ①을 거뒀으면 복원 때 그 전의 표시를 다시 지운다 (reEraseBodyInfo)", async () => {
    await send([{ date: DAY, weightKg: 73.4 }]);
    await deleteWeightRecord(X, DAY, test.db, later(1));
    const backup = await exportBackup(test.db, "test", later(2));
    await withdrawBodyStorageConsent(X, test.db, later(3));

    await restoreBackup(test.db, backup);
    expect(await markersOf(X)).toEqual([]);
  });
});
