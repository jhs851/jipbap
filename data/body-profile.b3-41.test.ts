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

// B3-41 몸 정보와 몸무게 기록 저장 (서버). 설계: docs/api-v3.md 8.1·8.5·8.6, 묶음 나 공통 용어 "몸 정보 칸 범위".
// 첫 ① 문구 버전은 B3-47에서 넣는다. 여기서는 버전 모듈을 바꿔 끼워 "v1"을 받게 한다(B3-40 테스트와 같은 방법).
// 주소·세션·두 사용자는 app/api/body-profile/body-profile.b3-41.test.ts.

const versions = vi.hoisted(() => ({
  storage: ["v1"] as string[],
  current: "v1" as string | null,
}));
vi.mock("../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: versions.storage,
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  get BODY_STORAGE_CONSENT_VERSION() {
    return versions.current;
  },
  BODY_AI_CONSENT_VERSION: "v1",
}));

const { agreeToBodyStorageConsent, withdrawBodyStorageConsent } = await import(
  "./body-consent.ts"
);
const {
  deleteWeightRecord,
  getBodyProfileView,
  listWeightRecords,
  saveBodyProfile,
  saveWeightRecord,
} = await import("./body-profile.ts");

const X = "body-x" as UserId;
const Y = "body-y" as UserId;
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
  versions.current = "v1";
  await test.db.delete(personalDataErasures);
  await test.db.delete(authUsers);
  for (const user of [X, Y]) {
    await insertApprovedUser(test.db, user);
    await insertDefaultSettings(test.db, user);
  }
  await agreeToBodyStorageConsent(X, "v1", test.db, T0);
});

/** 계산 예 가: 남, 1991년생, 175.0 cm, 75.0 kg, 앉아서 지냄, 근력 운동 함, 감량 5 kg / 13주. */
const EXAMPLE_GA = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  weightKg: 75,
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
} as const;

const save = (
  body: unknown,
  options: { user?: UserId; today?: string; now?: Date } = {},
) =>
  saveBodyProfile(
    options.user ?? X,
    body,
    options.today ?? TODAY,
    test.db,
    options.now ?? T0,
  );

const view = (user: UserId = X, today = TODAY) =>
  getBodyProfileView(user, today, test.db);

async function rowCounts(user: UserId = X) {
  const profiles = await test.db
    .select()
    .from(bodyProfiles)
    .where(eq(bodyProfiles.userId, user));
  const weights = await test.db
    .select()
    .from(weightRecords)
    .where(eq(weightRecords.userId, user));
  return { profiles: profiles.length, weights: weights.length };
}

describe("B3-41 1번: ① 있음이면 몸 정보를 저장·읽는다. 기초대사량이 없으면 성별·키 필수", () => {
  it("계산 예 가를 저장하면 그대로 읽힌다 (목표는 정한 날 고정: 70.0 kg, 2027-03-08)", async () => {
    expect(await save(EXAMPLE_GA)).toEqual({ ok: true });
    expect(await view()).toEqual({
      profile: {
        birthYear: 1991,
        sex: "male",
        heightCm: 175,
        heightSource: "manual",
        activity: "sedentary",
        strengthTraining: true,
        goalKind: "lose",
        goalAmountKg: 5,
        goalWeeks: 13,
        goalSetOn: TODAY,
        goalTargetWeightKg: 70,
        goalTargetDate: "2027-03-08",
        bmrKcal: null,
        bmrMeasuredOn: null,
        bmrWeightKg: null,
      },
      currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
      staleWeight: null,
    });
  });

  it("유지면 양·기간을 읽지 않고 목표 몸무게·날짜가 없다", async () => {
    expect(
      await save({
        ...EXAMPLE_GA,
        goalKind: "maintain",
        goalAmountKg: 999,
        goalWeeks: "x",
      }),
    ).toEqual({ ok: true });
    expect((await view()).profile).toMatchObject({
      goalKind: "maintain",
      goalAmountKg: null,
      goalWeeks: null,
      goalSetOn: TODAY,
      goalTargetWeightKg: null,
      goalTargetDate: null,
    });
  });

  it("기초대사량이 없으면 성별·키가 required, 있으면 없어도 저장된다 (계산 예 차)", async () => {
    const { sex: _sex, heightCm: _height, ...withoutSexHeight } = EXAMPLE_GA;
    expect(await save(withoutSexHeight)).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "sex", code: "required" },
        { field: "heightCm", code: "required" },
      ],
    });
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });

    expect(
      await save({
        ...withoutSexHeight,
        bmrKcal: 1450,
        bmrMeasuredOn: "2026-12-01",
      }),
    ).toEqual({ ok: true });
    expect((await view()).profile).toMatchObject({
      sex: null,
      heightCm: null,
      heightSource: null,
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      bmrWeightKg: 75,
    });
  });

  it("기초대사량과 잰 날은 함께: 하나만 오면 빠진 쪽이 required", async () => {
    expect(await save({ ...EXAMPLE_GA, bmrKcal: 1450 })).toMatchObject({
      errors: [{ field: "bmrMeasuredOn", code: "required" }],
    });
    expect(
      await save({ ...EXAMPLE_GA, bmrMeasuredOn: "2026-12-01" }),
    ).toMatchObject({ errors: [{ field: "bmrKcal", code: "required" }] });
  });

  it("태어난 해·몸무게·활동량·근력 운동 여부·목표는 늘 required (기초대사량이 있어도)", async () => {
    expect(await save({ bmrKcal: 1450, bmrMeasuredOn: "2026-12-01" })).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "birthYear", code: "required" },
        { field: "weightKg", code: "required" },
        { field: "activity", code: "required" },
        { field: "strengthTraining", code: "required" },
        { field: "goalKind", code: "required" },
      ],
    });
    expect(
      await save({ ...EXAMPLE_GA, goalAmountKg: null, goalWeeks: undefined }),
    ).toMatchObject({
      errors: [
        { field: "goalAmountKg", code: "required" },
        { field: "goalWeeks", code: "required" },
      ],
    });
  });

  it("모양이 틀린 값은 invalid (글자 숫자, 없는 선택지, 참·거짓이 아님, 날짜가 아님)", async () => {
    expect(
      await save({
        ...EXAMPLE_GA,
        weightKg: "75.0",
        sex: "other",
        activity: "lazy",
        strengthTraining: "yes",
        goalKind: "bulk",
        heightSource: "watch",
        bmrKcal: 1450,
        bmrMeasuredOn: "2026-02-30",
      }),
    ).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "weightKg", code: "invalid" },
        { field: "bmrMeasuredOn", code: "invalid" },
        { field: "sex", code: "invalid" },
        { field: "heightSource", code: "invalid" },
        { field: "activity", code: "invalid" },
        { field: "strengthTraining", code: "invalid" },
        { field: "goalKind", code: "invalid" },
      ],
    });
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });
});

describe("B3-41 2번 (경계): 칸마다 양 끝은 저장되고 한 칸 밖은 칸 이름이 든 거절, 소수 둘째 자리는 too_precise", () => {
  /** 한 칸만 바꿔 저장한 결과. 계산 예 가 + 넣은 기초대사량(잰 날 12-01)을 바탕으로. */
  const saveWith = (overrides: Record<string, unknown>) =>
    save({
      ...EXAMPLE_GA,
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      skeletalMuscleKg: 33,
      ...overrides,
    });

  const cases: [
    string,
    number | string,
    number | string,
    number | string,
    number | string,
  ][] = [
    // [칸, 밖(아래), 끝(아래), 끝(위), 밖(위)]
    ["heightCm", 99.9, 100, 250, 250.1],
    ["weightKg", 29.9, 30, 300, 300.1],
    ["birthYear", 1925, 1926, 2012, 2013],
    ["bmrKcal", 499, 500, 4000, 4001],
    ["skeletalMuscleKg", 4.9, 5, 100, 100.1],
    ["goalAmountKg", 0.4, 0.5, 50, 50.1],
    ["goalWeeks", 0, 1, 104, 105],
  ];

  for (const [field, below, low, high, above] of cases) {
    it(`${field}: ${below} 거절, ${low}·${high} 저장, ${above} 거절`, async () => {
      for (const value of [below, above]) {
        expect(await saveWith({ [field]: value })).toEqual({
          ok: false,
          reason: "invalid_input",
          errors: [{ field, code: "out_of_range" }],
        });
      }
      expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
      for (const value of [low, high]) {
        expect(await saveWith({ [field]: value })).toEqual({ ok: true });
      }
    });
  }

  it("기초대사량 잰 날: 오늘은 저장, 내일은 future_date", async () => {
    expect(await saveWith({ bmrMeasuredOn: "2026-12-08" })).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "bmrMeasuredOn", code: "future_date" }],
    });
    expect(await saveWith({ bmrMeasuredOn: TODAY })).toEqual({ ok: true });
  });

  it("태어난 해 범위는 오늘의 해로 정한다 (2027년이면 1927~2013)", async () => {
    expect(
      await save({ ...EXAMPLE_GA, birthYear: 2013 }, { today: "2027-01-04" }),
    ).toEqual({ ok: true });
    expect(
      await save({ ...EXAMPLE_GA, birthYear: 1926 }, { today: "2027-01-04" }),
    ).toMatchObject({ errors: [{ field: "birthYear", code: "out_of_range" }] });
  });

  it("직접 넣은 값의 소수 둘째 자리(키 175.25, 몸무게 75.05 등)는 too_precise이고 아무것도 저장되지 않는다", async () => {
    expect(
      await saveWith({
        heightCm: 175.25,
        weightKg: 75.05,
        skeletalMuscleKg: 33.15,
        goalAmountKg: 4.99,
        birthYear: 1991.5,
        bmrKcal: 1450.5,
        goalWeeks: 12.5,
      }),
    ).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "birthYear", code: "too_precise" },
        { field: "weightKg", code: "too_precise" },
        { field: "skeletalMuscleKg", code: "too_precise" },
        { field: "bmrKcal", code: "too_precise" },
        { field: "heightCm", code: "too_precise" },
        { field: "goalAmountKg", code: "too_precise" },
        { field: "goalWeeks", code: "too_precise" },
      ],
    });
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });

  it("소수 첫째 자리는 그대로 저장된다 (175.3, 75.4, 부동소수 표기 오차 없음)", async () => {
    expect(await saveWith({ heightCm: 175.3, weightKg: 75.4 })).toEqual({
      ok: true,
    });
    const read = await view();
    expect(read.profile?.heightCm).toBe(175.3);
    expect(read.currentWeight?.weightKg).toBe(75.4);
  });
});

describe("B3-41 3번: 몸 정보의 몸무게는 그날 몸무게 기록(직접), 넣은 기초대사량은 그날 몸무게와 함께", () => {
  it("몸무게 75.0으로 저장하면 오늘 기록(직접)이 75.0, 골격근량도 같은 줄", async () => {
    await save({ ...EXAMPLE_GA, skeletalMuscleKg: 33.2 });
    expect(await listWeightRecords(X, test.db)).toEqual([
      {
        date: TODAY,
        weightKg: 75,
        skeletalMuscleKg: 33.2,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
  });

  it("오늘 건강 앱 줄이 있으면 직접으로 바뀌고 체지방률은 지워진다, 골격근량을 보내지 않으면 오늘 줄의 골격근량은 그대로", async () => {
    await test.db.insert(weightRecords).values({
      userId: X,
      date: TODAY,
      weightKg: 73.6,
      bodyFatPct: 21.7,
      source: "health",
    });
    await save(EXAMPLE_GA);
    expect(await listWeightRecords(X, test.db)).toEqual([
      {
        date: TODAY,
        weightKg: 75,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
    await saveWeightRecord(
      X,
      TODAY,
      { weightKg: 75, skeletalMuscleKg: 33.2 },
      TODAY,
      test.db,
    );
    await save({ ...EXAMPLE_GA, weightKg: 74.8 });
    expect(await listWeightRecords(X, test.db)).toMatchObject([
      { date: TODAY, weightKg: 74.8, skeletalMuscleKg: 33.2 },
    ]);
  });

  it("기초대사량을 넣으면 그때의 지금 몸무게가 남고, 그대로 두면 바뀌지 않고, 고치면 새 몸무게로", async () => {
    const bmr = { bmrKcal: 1450, bmrMeasuredOn: "2026-12-01" };
    await save({ ...EXAMPLE_GA, weightKg: 60, ...bmr });
    expect((await view()).profile).toMatchObject({
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      bmrWeightKg: 60,
    });
    // 다음 날 몸무게만 바꿔 저장: 넣은 기초대사량은 그대로라 그날 몸무게도 그대로 (계산 예 타의 기준)
    await save(
      { ...EXAMPLE_GA, weightKg: 65.1, ...bmr },
      { today: "2026-12-08" },
    );
    expect((await view(X, "2026-12-08")).profile?.bmrWeightKg).toBe(60);
    // 잰 날을 고치면 지금 몸무게로
    await save(
      {
        ...EXAMPLE_GA,
        weightKg: 65.1,
        bmrKcal: 1450,
        bmrMeasuredOn: "2026-12-08",
      },
      { today: "2026-12-08" },
    );
    expect((await view(X, "2026-12-08")).profile?.bmrWeightKg).toBe(65.1);
    // 값을 고쳐도
    await save(
      {
        ...EXAMPLE_GA,
        weightKg: 66,
        bmrKcal: 1500,
        bmrMeasuredOn: "2026-12-08",
      },
      { today: "2026-12-09" },
    );
    expect((await view(X, "2026-12-09")).profile).toMatchObject({
      bmrKcal: 1500,
      bmrWeightKg: 66,
    });
    // 지우면 셋 다 없음
    await save({ ...EXAMPLE_GA, weightKg: 66 }, { today: "2026-12-09" });
    expect((await view(X, "2026-12-09")).profile).toMatchObject({
      bmrKcal: null,
      bmrMeasuredOn: null,
      bmrWeightKg: null,
    });
  });

  it("목표: 같은 목표로 다시 저장하면 정한 날·목표 몸무게·목표 날짜를 그대로 두고, 바꾸면 그날 새로 정한다", async () => {
    await save(EXAMPLE_GA);
    // 4주 뒤 73.0 kg, 키만 고침 → 목표는 그대로 (계산 예 파의 상태)
    await save(
      { ...EXAMPLE_GA, weightKg: 73, heightCm: 175.5 },
      { today: "2027-01-04" },
    );
    expect((await view(X, "2027-01-04")).profile).toMatchObject({
      heightCm: 175.5,
      goalSetOn: TODAY,
      goalTargetWeightKg: 70,
      goalTargetDate: "2027-03-08",
    });
    // 기간을 바꿈 → 오늘 73.0에서 새로 정함
    await save(
      { ...EXAMPLE_GA, weightKg: 73, goalWeeks: 10 },
      { today: "2027-01-04" },
    );
    expect((await view(X, "2027-01-04")).profile).toMatchObject({
      goalWeeks: 10,
      goalSetOn: "2027-01-04",
      goalTargetWeightKg: 68,
      goalTargetDate: "2027-03-15",
    });
  });

  it("목표: 같은 값이어도 저장된 목표가 끝났으면(날짜 지남·닿음) 오늘 새로 정한다", async () => {
    await save(EXAMPLE_GA);
    // 목표 몸무게 70.0에 닿음
    await save({ ...EXAMPLE_GA, weightKg: 70 }, { today: "2027-01-04" });
    expect((await view(X, "2027-01-04")).profile).toMatchObject({
      goalSetOn: "2027-01-04",
      goalTargetWeightKg: 65,
      goalTargetDate: "2027-04-05",
    });
    // 목표 날짜 2027-04-05가 지남
    await save({ ...EXAMPLE_GA, weightKg: 69 }, { today: "2027-04-05" });
    expect((await view(X, "2027-04-05")).profile).toMatchObject({
      goalSetOn: "2027-04-05",
      goalTargetWeightKg: 64,
      goalTargetDate: "2027-07-05",
    });
  });

  it("created_at은 처음 만든 때 그대로, 몸무게 기록의 updated_at은 쓸 때마다 지금 (복원 때 다시 지우기의 기준)", async () => {
    await save(EXAMPLE_GA, { now: T0 });
    await save({ ...EXAMPLE_GA, weightKg: 74 }, { now: later(30) });
    const [profile] = await test.db
      .select()
      .from(bodyProfiles)
      .where(eq(bodyProfiles.userId, X));
    expect(profile?.createdAt).toEqual(T0);
    expect(profile?.updatedAt).toEqual(later(30));
    const [weight] = await test.db
      .select()
      .from(weightRecords)
      .where(eq(weightRecords.userId, X));
    expect(weight?.updatedAt).toEqual(later(30));
    await saveWeightRecord(
      X,
      TODAY,
      { weightKg: 73.9 },
      TODAY,
      test.db,
      later(60),
    );
    const [rewritten] = await test.db
      .select()
      .from(weightRecords)
      .where(eq(weightRecords.userId, X));
    expect(rewritten?.updatedAt).toEqual(later(60));
  });
});

describe("복원 때 다시 지우기와 맞물림 (B3-40 5번, api-v3 8.1)", () => {
  it("거두기 전 백업으로 복원하면 저장 주소로 넣은 몸 정보·몸무게가 돌아오지 않는다", async () => {
    await save(EXAMPLE_GA, { now: T0 });
    await save({ ...EXAMPLE_GA, weightKg: 74.5 }, { now: later(5) });
    const backup = await exportBackup(test.db, "test");
    await withdrawBodyStorageConsent(X, test.db, later(10));
    const restored = await restoreBackup(test.db, backup);
    expect(restored.reErasedBodyRows).toBe(2);
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });

  it("다시 동의한 뒤 저장하고 고친 몸 정보·몸무게는 다음 복원에서 지우지 않는다", async () => {
    await save(EXAMPLE_GA, { now: T0 });
    await withdrawBodyStorageConsent(X, test.db, later(10));
    await agreeToBodyStorageConsent(X, "v1", test.db, later(20));
    await save(EXAMPLE_GA, { now: later(30) });
    await save({ ...EXAMPLE_GA, weightKg: 74.5 }, { now: later(40) });
    await saveWeightRecord(
      X,
      "2026-12-01",
      { weightKg: 76 },
      TODAY,
      test.db,
      later(50),
    );
    const restored = await restoreBackup(
      test.db,
      await exportBackup(test.db, "test"),
    );
    expect(restored.reErasedBodyRows).toBe(0);
    expect(await rowCounts()).toEqual({ profiles: 1, weights: 2 });
  });
});

describe("B3-41 4번: 몸무게 기록은 날짜마다 하나, 미래 거절, 골격근량은 같은 줄, 고치기·지우기, 최신순·출처", () => {
  const put = (date: string, body: unknown) =>
    saveWeightRecord(X, date, body, TODAY, test.db);

  it("같은 날 다시 넣으면 그 줄을 고친다 (줄이 늘지 않음)", async () => {
    expect(await put(TODAY, { weightKg: 72.4 })).toEqual({ ok: true });
    expect(await put(TODAY, { weightKg: 72 })).toEqual({ ok: true });
    expect(await listWeightRecords(X, test.db)).toEqual([
      {
        date: TODAY,
        weightKg: 72,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
  });

  it("미래 날짜는 date의 future_date, 오늘은 된다", async () => {
    expect(await put("2026-12-08", { weightKg: 72.4 })).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "date", code: "future_date" }],
    });
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });

  it("칸 범위·소수 둘째 자리는 몸 정보와 같다", async () => {
    expect(
      await put(TODAY, { weightKg: 300.1, skeletalMuscleKg: 4.9 }),
    ).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "weightKg", code: "out_of_range" },
        { field: "skeletalMuscleKg", code: "out_of_range" },
      ],
    });
    expect(await put(TODAY, { weightKg: 75.05 })).toMatchObject({
      errors: [{ field: "weightKg", code: "too_precise" }],
    });
    expect(await put(TODAY, { skeletalMuscleKg: 33 })).toMatchObject({
      errors: [{ field: "weightKg", code: "required" }],
    });
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });

  it("골격근량은 몸무게와 같은 줄에만 있고, 고칠 때 보내지 않으면 없어진다", async () => {
    await put("2026-12-05", { weightKg: 75.4, skeletalMuscleKg: 33.2 });
    expect(await listWeightRecords(X, test.db)).toMatchObject([
      { date: "2026-12-05", weightKg: 75.4, skeletalMuscleKg: 33.2 },
    ]);
    await put("2026-12-05", { weightKg: 75.4 });
    expect(await listWeightRecords(X, test.db)).toMatchObject([
      { date: "2026-12-05", skeletalMuscleKg: null },
    ]);
  });

  it("건강 앱 줄을 고치면 직접이 된다 (같은 날은 직접이 이김)", async () => {
    await test.db.insert(weightRecords).values({
      userId: X,
      date: "2026-12-06",
      weightKg: 73.6,
      bodyFatPct: 21.7,
      source: "health",
    });
    await put("2026-12-06", { weightKg: 73.5 });
    expect(await listWeightRecords(X, test.db)).toEqual([
      {
        date: "2026-12-06",
        weightKg: 73.5,
        skeletalMuscleKg: null,
        bodyFatPct: null,
        source: "manual",
      },
    ]);
  });

  it("목록은 최신순이고 줄마다 출처가 온다, 지우기는 그날만", async () => {
    await put("2026-12-01", { weightKg: 76 });
    await put(TODAY, { weightKg: 75 });
    await test.db.insert(weightRecords).values({
      userId: X,
      date: "2026-12-04",
      bodyFatPct: 21.7,
      source: "health",
    });
    expect(
      (await listWeightRecords(X, test.db)).map((row) => [
        row.date,
        row.source,
      ]),
    ).toEqual([
      [TODAY, "manual"],
      ["2026-12-04", "health"],
      ["2026-12-01", "manual"],
    ]);
    expect(await deleteWeightRecord(X, "2026-12-04", test.db)).toEqual({
      ok: true,
    });
    expect(await deleteWeightRecord(X, "2026-11-01", test.db)).toEqual({
      ok: true,
    });
    expect(
      (await listWeightRecords(X, test.db)).map((row) => row.date),
    ).toEqual([TODAY, "2026-12-01"]);
  });

  it("지금 몸무게는 몸무게가 있는 가장 최근 줄 (체지방률만 있는 건강 앱 줄은 건너뜀)", async () => {
    await put("2026-12-05", { weightKg: 75.4 });
    await test.db.insert(weightRecords).values({
      userId: X,
      date: TODAY,
      bodyFatPct: 21.7,
      source: "health",
    });
    expect((await view()).currentWeight).toEqual({
      date: "2026-12-05",
      weightKg: 75.4,
      source: "manual",
    });
  });

  it("오래된 몸무게 경계: 오늘 2026-12-21이면 12-07(14일 전)은 아님, 12-06(15일 전)은 오래됨", async () => {
    await put("2026-12-07", { weightKg: 75 });
    expect((await view(X, "2026-12-21")).staleWeight).toBeNull();
    await deleteWeightRecord(X, "2026-12-07", test.db);
    await put("2026-12-06", { weightKg: 75 });
    expect((await view(X, "2026-12-21")).staleWeight).toEqual({
      since: "2026-12-06",
    });
  });
});

describe("B3-41 5번: 몸무게 기록을 모두 지우면 지금 몸무게가 없다", () => {
  it("currentWeight·staleWeight가 null이고 몸 정보는 그대로", async () => {
    await save(EXAMPLE_GA);
    await deleteWeightRecord(X, TODAY, test.db);
    expect(await view()).toMatchObject({
      currentWeight: null,
      staleWeight: null,
      profile: { birthYear: 1991 },
    });
  });
});

describe("B3-41 6번: ① 없음 / ① 다시 동의 전이면 저장은 body_consent_required (B3-40 1·6번)", () => {
  it("① 없음: 몸 정보·몸무게 저장 모두 거절, 아무것도 남지 않고 읽기는 빈 값", async () => {
    expect(await save(EXAMPLE_GA, { user: Y })).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(
      await saveWeightRecord(Y, TODAY, { weightKg: 75 }, TODAY, test.db),
    ).toEqual({ ok: false, reason: "body_consent_required" });
    expect(await rowCounts(Y)).toEqual({ profiles: 0, weights: 0 });
    expect(await view(Y)).toEqual({
      profile: null,
      currentWeight: null,
      staleWeight: null,
    });
    expect(await listWeightRecords(Y, test.db)).toEqual([]);
  });

  it("① 없음이면 칸 오류보다 동의 거절이 먼저다", async () => {
    expect(await save({}, { user: Y })).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
  });

  it("① 거둠: 저장 거절, 다시 동의하면 빈 상태에서 저장된다", async () => {
    await save(EXAMPLE_GA);
    await withdrawBodyStorageConsent(X, test.db, later(10));
    expect(await save(EXAMPLE_GA)).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await view()).toEqual({
      profile: null,
      currentWeight: null,
      staleWeight: null,
    });
    await agreeToBodyStorageConsent(X, "v1", test.db, later(20));
    expect(await save(EXAMPLE_GA)).toEqual({ ok: true });
  });

  it("다시 동의 전(문구 버전이 목록에서 빠짐): 저장은 거절, 저장된 것은 그대로 읽힌다, 지우기는 된다", async () => {
    await save(EXAMPLE_GA);
    versions.storage.splice(0, versions.storage.length, "v2");
    versions.current = "v2";
    expect(await save({ ...EXAMPLE_GA, weightKg: 74 })).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(
      await saveWeightRecord(X, TODAY, { weightKg: 74 }, TODAY, test.db),
    ).toEqual({ ok: false, reason: "body_consent_required" });
    expect(await view()).toMatchObject({
      profile: { birthYear: 1991 },
      currentWeight: { weightKg: 75 },
    });
    expect(await listWeightRecords(X, test.db)).toHaveLength(1);
    expect(await deleteWeightRecord(X, TODAY, test.db)).toEqual({ ok: true });
    expect(await listWeightRecords(X, test.db)).toEqual([]);
  });
});

describe("B3-41 7번: 남의 것은 닿지 않는다 (데이터 함수. 세션은 주소 테스트·섞임 검사)", () => {
  it("Y의 저장·지우기는 X의 몸 정보·몸무게 기록을 바꾸지 않는다", async () => {
    await save(EXAMPLE_GA);
    await agreeToBodyStorageConsent(Y, "v1", test.db, T0);
    await save({ ...EXAMPLE_GA, weightKg: 90, birthYear: 1980 }, { user: Y });
    await deleteWeightRecord(Y, TODAY, test.db);
    expect(await view()).toMatchObject({
      profile: { birthYear: 1991 },
      currentWeight: { date: TODAY, weightKg: 75 },
    });
    expect(await view(Y)).toMatchObject({
      profile: { birthYear: 1980 },
      currentWeight: null,
    });
  });
});

describe("B3-41 8번 (331행): 키 출처", () => {
  it("앱이 건강 앱에서 채운 그대로라고 보내면 건강 앱, 숫자를 바꿔 저장(heightSource 없음)하면 직접", async () => {
    await save({ ...EXAMPLE_GA, heightSource: "health" });
    expect((await view()).profile).toMatchObject({
      heightCm: 175,
      heightSource: "health",
    });
    await save({ ...EXAMPLE_GA, heightCm: 175.5 });
    expect((await view()).profile).toMatchObject({
      heightCm: 175.5,
      heightSource: "manual",
    });
    await save({ ...EXAMPLE_GA, heightSource: "manual" });
    expect((await view()).profile?.heightSource).toBe("manual");
  });

  it("키가 없으면 출처도 없다 (보내도 무시)", async () => {
    await save({
      ...EXAMPLE_GA,
      heightCm: null,
      heightSource: "health",
      bmrKcal: 1700,
      bmrMeasuredOn: TODAY,
    });
    expect((await view()).profile).toMatchObject({
      heightCm: null,
      heightSource: null,
    });
  });

  it("① 거두기 때 키 출처도 몸 정보와 함께 지워진다", async () => {
    await save({ ...EXAMPLE_GA, heightSource: "health" });
    await withdrawBodyStorageConsent(X, test.db, later(10));
    expect(await rowCounts()).toEqual({ profiles: 0, weights: 0 });
  });
});
