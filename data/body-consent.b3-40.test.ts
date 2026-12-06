import { and, eq } from "drizzle-orm";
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
  consentRecords,
  conversations,
  personalDataErasures,
  settings,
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
import { AI_CONSENT_VERSION } from "../domain/ai-consent.ts";

// B3-40 몸 정보 동의 둘: 기록·거두기 (서버). 설계: docs/api-v3.md 8.1·8.2·8.5·8.6.
// 첫 문구 버전은 B3-47에서 넣는다(그 전에는 받는 목록이 비어 있다). 여기서는 버전 모듈을 바꿔 끼워 버전 "v1"을 받게 한다.
// 6번(문구 버전이 바뀜)은 같은 목록을 테스트 안에서 바꾼다.

const versions = vi.hoisted(() => ({
  storage: ["v1"] as string[],
  ai: ["v1"] as string[],
  currentStorage: "v1" as string | null,
  currentAi: "v1" as string | null,
}));
vi.mock("../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: versions.storage,
  BODY_AI_CONSENT_VERSIONS: versions.ai,
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  get BODY_STORAGE_CONSENT_VERSION() {
    return versions.currentStorage;
  },
  get BODY_AI_CONSENT_VERSION() {
    return versions.currentAi;
  },
}));

const {
  agreeToBodyAiConsent,
  agreeToBodyStorageConsent,
  bodyConsentVersions,
  canSendBodyInfoToAi,
  getBodyConsentView,
  hasValidBodyConsent,
  withdrawBodyAiConsent,
  withdrawBodyStorageConsent,
} = await import("./body-consent.ts");

const X = "body-x" as UserId;
const Y = "body-y" as UserId;
const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-07T03:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

/** 목록을 제자리에서 바꾼다 (모듈이 같은 배열을 본다). */
function setVersions(
  kind: "storage" | "ai",
  list: readonly string[],
  current: string | null,
) {
  versions[kind].splice(0, versions[kind].length, ...list);
  if (kind === "storage") versions.currentStorage = current;
  else versions.currentAi = current;
}

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  setVersions("storage", ["v1"], "v1");
  setVersions("ai", ["v1"], "v1");
  await test.db.delete(personalDataErasures);
  await test.db.delete(authUsers);
  for (const user of [X, Y]) {
    await insertApprovedUser(test.db, user);
    await insertDefaultSettings(test.db, user);
  }
});

async function enableAi(userId: UserId) {
  await test.db
    .update(authUsers)
    .set({ aiEnabled: true })
    .where(eq(authUsers.id, userId));
  await test.db
    .insert(consentRecords)
    .values({ userId, kind: "ai", version: AI_CONSENT_VERSION });
}

/** ①·②를 주고(AI 켜짐·AI 동의 포함) 몸 정보 한 줄과 몸무게 기록 두 줄을 넣는다. */
async function withBodyInfo(userId: UserId, when: Date = T0) {
  await enableAi(userId);
  expect(await agreeToBodyStorageConsent(userId, "v1", test.db, when)).toEqual({
    ok: true,
  });
  expect(await agreeToBodyAiConsent(userId, "v1", test.db, when)).toEqual({
    ok: true,
  });
  await test.db.insert(bodyProfiles).values({
    userId,
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    heightSource: "manual",
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "lose",
    goalAmountKg: 5,
    goalWeeks: 13,
    goalSetOn: "2026-12-07",
    goalTargetWeightKg: 70,
    goalTargetDate: "2027-03-08",
    createdAt: when,
    updatedAt: when,
  });
  await test.db.insert(weightRecords).values([
    {
      userId,
      date: "2026-12-06",
      weightKg: 75.4,
      source: "manual",
      updatedAt: when,
    },
    {
      userId,
      date: "2026-12-07",
      weightKg: 75,
      source: "health",
      bodyFatPct: 20.1,
      updatedAt: when,
    },
  ]);
}

async function rowsOf(userId: UserId) {
  const count = async (rows: Promise<unknown[]>) => (await rows).length;
  return {
    body_profiles: await count(
      test.db
        .select()
        .from(bodyProfiles)
        .where(eq(bodyProfiles.userId, userId)),
    ),
    weight_records: await count(
      test.db
        .select()
        .from(weightRecords)
        .where(eq(weightRecords.userId, userId)),
    ),
    consent_records: await count(
      test.db
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.userId, userId)),
    ),
    settings: await count(
      test.db.select().from(settings).where(eq(settings.userId, userId)),
    ),
    conversations: await count(
      test.db
        .select()
        .from(conversations)
        .where(eq(conversations.userId, userId)),
    ),
  };
}

async function consentRows(userId: UserId, kind: "body_storage" | "body_ai") {
  return test.db
    .select({
      version: consentRecords.version,
      agreedAt: consentRecords.agreedAt,
      withdrawnAt: consentRecords.withdrawnAt,
    })
    .from(consentRecords)
    .where(
      and(eq(consentRecords.userId, userId), eq(consentRecords.kind, kind)),
    )
    .orderBy(consentRecords.id);
}

describe("B3-40 1번: ① 없음이면 저장의 확인 지점이 닫혀 있고, 읽을 것이 없다", () => {
  it("동의한 적 없음 → 저장 확인 false, 상태 none", async () => {
    expect(await hasValidBodyConsent(X, "body_storage", test.db)).toBe(false);
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "none", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    expect(await rowsOf(X)).toMatchObject({
      body_profiles: 0,
      weight_records: 0,
    });
  });

  it("받는 목록이 비어 있는 동안(B3-47 전)은 동의할 수 없고 지금 버전은 null이다", async () => {
    setVersions("storage", [], null);
    setVersions("ai", [], null);
    expect(await agreeToBodyStorageConsent(X, "v1", test.db, T0)).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(await hasValidBodyConsent(X, "body_storage", test.db)).toBe(false);
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "none", version: null },
      ai: { status: "none", version: null },
    });
    expect(await rowsOf(X)).toMatchObject({ consent_records: 0 });
  });
});

describe("B3-40 2번: ① 동의는 누가·언제·어떤 버전인지 남고 상태가 agreed다", () => {
  it("동의 → 줄 하나, 같은 버전을 다시 눌러도 한 줄", async () => {
    expect(await agreeToBodyStorageConsent(X, "v1", test.db, T0)).toEqual({
      ok: true,
    });
    expect(
      await agreeToBodyStorageConsent(X, "v1", test.db, at(DAY_MS)),
    ).toEqual({ ok: true });
    expect(await consentRows(X, "body_storage")).toEqual([
      { version: "v1", agreedAt: T0, withdrawnAt: null },
    ]);
    expect(await hasValidBodyConsent(X, "body_storage", test.db)).toBe(true);
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    // Y는 그대로
    expect(await getBodyConsentView(Y, test.db)).toMatchObject({
      storage: { status: "none" },
    });
  });

  it.each(["v0", "", 7, null, undefined])(
    "받는 버전이 아님(%s) → invalid_input, 남기지 않음",
    async (version) => {
      expect(await agreeToBodyStorageConsent(X, version, test.db, T0)).toEqual({
        ok: false,
        reason: "invalid_input",
      });
      expect(await consentRows(X, "body_storage")).toEqual([]);
    },
  );
});

describe("B3-40 3번: ② 동의는 ①·AI 켜짐·AI 동의가 모두 있어야 한다", () => {
  it("① 없음 → body_consent_required (AI가 켜져 있어도)", async () => {
    await enableAi(X);
    expect(await agreeToBodyAiConsent(X, "v1", test.db, T0)).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await consentRows(X, "body_ai")).toEqual([]);
  });

  it("①이 다시 동의 전(outdated) → body_consent_required", async () => {
    await enableAi(X);
    await agreeToBodyStorageConsent(X, "v1", test.db, T0);
    setVersions("storage", ["v2"], "v2");
    expect(await agreeToBodyAiConsent(X, "v1", test.db, T0)).toEqual({
      ok: false,
      reason: "body_consent_required",
    });
    expect(await consentRows(X, "body_ai")).toEqual([]);
  });

  it("① 있음 + AI 꺼짐 → ai_disabled", async () => {
    await agreeToBodyStorageConsent(X, "v1", test.db, T0);
    expect(await agreeToBodyAiConsent(X, "v1", test.db, T0)).toEqual({
      ok: false,
      reason: "ai_disabled",
    });
    expect(await consentRows(X, "body_ai")).toEqual([]);
  });

  it("① 있음 + AI 켜짐 + AI 동의 없음(거둠) → ai_consent_required", async () => {
    await enableAi(X);
    await test.db
      .update(consentRecords)
      .set({ withdrawnAt: T0 })
      .where(and(eq(consentRecords.userId, X), eq(consentRecords.kind, "ai")));
    await agreeToBodyStorageConsent(X, "v1", test.db, T0);
    expect(await agreeToBodyAiConsent(X, "v1", test.db, T0)).toEqual({
      ok: false,
      reason: "ai_consent_required",
    });
    expect(await consentRows(X, "body_ai")).toEqual([]);
  });

  it("모두 있음 + 받는 버전이 아님 → invalid_input, 모두 있음 + 받는 버전 → 동의", async () => {
    await enableAi(X);
    await agreeToBodyStorageConsent(X, "v1", test.db, T0);
    expect(await agreeToBodyAiConsent(X, "v0", test.db, T0)).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(await agreeToBodyAiConsent(X, "v1", test.db, T0)).toEqual({
      ok: true,
    });
    expect(await consentRows(X, "body_ai")).toEqual([
      { version: "v1", agreedAt: T0, withdrawnAt: null },
    ]);
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
  });
});

describe("B3-40 4번: ② 거두기 → AI로 보내지 않고, 몸 정보·몸무게 기록은 그대로", () => {
  it("거둠 → 보낼 수 없음, 줄 수 그대로, ①은 agreed", async () => {
    await withBodyInfo(X);
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
    const before = await rowsOf(X);

    expect(await withdrawBodyAiConsent(X, test.db, at(DAY_MS))).toEqual({
      ok: true,
    });

    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);
    expect(await rowsOf(X)).toEqual(before);
    expect(await consentRows(X, "body_ai")).toEqual([
      { version: "v1", agreedAt: T0, withdrawnAt: at(DAY_MS) },
    ]);
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    // 지운 일은 남기지 않는다(지운 것이 없다)
    expect(await test.db.select().from(personalDataErasures)).toEqual([]);
  });

  it("②가 있어도 AI가 꺼지거나 AI 동의를 거두면 보내지 않는다 (공통 사실 4)", async () => {
    await withBodyInfo(X);
    await test.db
      .update(authUsers)
      .set({ aiEnabled: false })
      .where(eq(authUsers.id, X));
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);
    await test.db
      .update(authUsers)
      .set({ aiEnabled: true })
      .where(eq(authUsers.id, X));
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
    await test.db
      .update(consentRecords)
      .set({ withdrawnAt: T0 })
      .where(and(eq(consentRecords.userId, X), eq(consentRecords.kind, "ai")));
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);
  });
});

describe("B3-40 5번: ① 거두기 → 그 사람의 몸 정보·몸무게 기록을 모두 지우고 ②도 거둔다", () => {
  it("X만 지워지고 하루 기준·대화 기록·동의 이력·Y의 줄은 그대로", async () => {
    await withBodyInfo(X);
    await withBodyInfo(Y);
    await test.db
      .insert(conversations)
      .values({ userId: X, lastActivityAt: T0, turnCount: 1 });
    const xBefore = await rowsOf(X);
    const yBefore = await rowsOf(Y);
    const [xSettings] = await test.db
      .select()
      .from(settings)
      .where(eq(settings.userId, X));

    expect(await withdrawBodyStorageConsent(X, test.db, at(DAY_MS))).toEqual({
      ok: true,
    });

    expect(await rowsOf(X)).toEqual({
      ...xBefore,
      body_profiles: 0,
      weight_records: 0,
    });
    expect(await rowsOf(Y)).toEqual(yBefore);
    expect(
      await test.db.select().from(settings).where(eq(settings.userId, X)),
    ).toEqual([xSettings]);
    for (const kind of ["body_storage", "body_ai"] as const) {
      expect(await consentRows(X, kind)).toEqual([
        { version: "v1", agreedAt: T0, withdrawnAt: at(DAY_MS) },
      ]);
      expect(await consentRows(Y, kind)).toEqual([
        { version: "v1", agreedAt: T0, withdrawnAt: null },
      ]);
    }
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "none", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);
    expect(await canSendBodyInfoToAi(Y, test.db)).toBe(true);
    expect(await test.db.select().from(personalDataErasures)).toEqual([
      {
        userId: X,
        kind: "body_info",
        conversationId: null,
        erasedAt: at(DAY_MS),
      },
    ]);
  });

  it("다시 ①에 동의하면 빈 상태에서 시작한다 (②는 거둔 채)", async () => {
    await withBodyInfo(X);
    await withdrawBodyStorageConsent(X, test.db, at(DAY_MS));
    await agreeToBodyStorageConsent(X, "v1", test.db, at(2 * DAY_MS));
    expect(await rowsOf(X)).toMatchObject({
      body_profiles: 0,
      weight_records: 0,
    });
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "none", version: "v1" },
    });
  });

  it("동의도 몸 정보도 없는데 거둠 → ok, 지운 일을 남기지 않는다", async () => {
    expect(await withdrawBodyStorageConsent(X, test.db, T0)).toEqual({
      ok: true,
    });
    expect(await test.db.select().from(personalDataErasures)).toEqual([]);
  });

  it("거두기 전에 만든 백업으로 복원해도 지운 몸 정보·몸무게 기록이 돌아오지 않고 ①·②는 거둔 상태다", async () => {
    await withBodyInfo(X);
    await withBodyInfo(Y);
    const backup = await exportBackup(test.db, "test");

    await withdrawBodyStorageConsent(X, test.db, at(DAY_MS));
    const restored = await restoreBackup(test.db, backup);

    // X의 몸 정보 1줄과 몸무게 기록 2줄
    expect(restored.reErasedBodyRows).toBe(3);
    expect(await rowsOf(X)).toMatchObject({
      body_profiles: 0,
      weight_records: 0,
    });
    expect(await getBodyConsentView(X, test.db)).toMatchObject({
      storage: { status: "none" },
      ai: { status: "none" },
    });
    for (const kind of ["body_storage", "body_ai"] as const) {
      expect(await consentRows(X, kind)).toEqual([
        { version: "v1", agreedAt: T0, withdrawnAt: at(DAY_MS) },
      ]);
    }
    // Y는 그대로 (지운 일이 없다)
    expect(await rowsOf(Y)).toMatchObject({
      body_profiles: 1,
      weight_records: 2,
    });
    expect(await canSendBodyInfoToAi(Y, test.db)).toBe(true);
  });

  it("거둔 뒤 다시 동의하고 새로 넣은 몸 정보는 다음 복원에서도 지우지 않는다", async () => {
    await withBodyInfo(X);
    await withdrawBodyStorageConsent(X, test.db, at(DAY_MS));
    // 다시 ①·②, 새 몸 정보 (거둔 뒤)
    await withBodyInfo(X, at(2 * DAY_MS));

    const second = await restoreBackup(
      test.db,
      await exportBackup(test.db, "test"),
    );
    expect(second.reErasedBodyRows).toBe(0);
    expect(await rowsOf(X)).toMatchObject({
      body_profiles: 1,
      weight_records: 2,
    });
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
  });
});

describe("B3-40 6번: 문구 버전이 바뀌면 그 동의는 다시 동의 전이다", () => {
  it("①: outdated → 저장 확인 false, 저장된 것은 그대로, 다시 동의하면 agreed", async () => {
    await withBodyInfo(X);
    const before = await rowsOf(X);
    setVersions("storage", ["v2"], "v2");

    expect(await hasValidBodyConsent(X, "body_storage", test.db)).toBe(false);
    expect(await getBodyConsentView(X, test.db)).toMatchObject({
      storage: { status: "outdated", version: "v2" },
    });
    expect(await rowsOf(X)).toEqual(before);
    // ①이 다시 동의 전이면 ②가 남아 있어도 AI로 보내지 않는다
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);

    expect(
      await agreeToBodyStorageConsent(X, "v2", test.db, at(DAY_MS)),
    ).toEqual({ ok: true });
    expect(await hasValidBodyConsent(X, "body_storage", test.db)).toBe(true);
    expect(await getBodyConsentView(X, test.db)).toMatchObject({
      storage: { status: "agreed", version: "v2" },
    });
    expect(await rowsOf(X)).toEqual({
      ...before,
      consent_records: before.consent_records + 1,
    });
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
  });

  it("②: outdated → AI로 보내지 않고, 다시 동의하면 보낸다", async () => {
    await withBodyInfo(X);
    setVersions("ai", ["v2"], "v2");
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(false);
    expect(await getBodyConsentView(X, test.db)).toMatchObject({
      storage: { status: "agreed" },
      ai: { status: "outdated", version: "v2" },
    });
    expect(await agreeToBodyAiConsent(X, "v2", test.db, at(DAY_MS))).toEqual({
      ok: true,
    });
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
  });

  it("새 버전을 받는 목록에 더하는 1단계에서는 옛 버전 동의가 그대로 유효하다 (설계 7.1)", async () => {
    await withBodyInfo(X);
    setVersions("storage", ["v1", "v2"], "v1");
    setVersions("ai", ["v1", "v2"], "v1");
    expect(await getBodyConsentView(X, test.db)).toEqual({
      storage: { status: "agreed", version: "v1" },
      ai: { status: "agreed", version: "v1" },
    });
    expect(await canSendBodyInfoToAi(X, test.db)).toBe(true);
  });
});

describe("B3-40 7번: 동의·거두기를 여러 번 하면 이력이 모두 남는다", () => {
  it("동의 → 거둠 → 동의 → 거둠: 줄 둘, 시각·버전·거둔 시각", async () => {
    await enableAi(X);
    await agreeToBodyStorageConsent(X, "v1", test.db, T0);
    await agreeToBodyAiConsent(X, "v1", test.db, T0);
    await withdrawBodyAiConsent(X, test.db, at(DAY_MS));
    await agreeToBodyAiConsent(X, "v1", test.db, at(2 * DAY_MS));
    await withdrawBodyStorageConsent(X, test.db, at(3 * DAY_MS));
    await agreeToBodyStorageConsent(X, "v1", test.db, at(4 * DAY_MS));

    expect(await consentRows(X, "body_storage")).toEqual([
      { version: "v1", agreedAt: T0, withdrawnAt: at(3 * DAY_MS) },
      { version: "v1", agreedAt: at(4 * DAY_MS), withdrawnAt: null },
    ]);
    expect(await consentRows(X, "body_ai")).toEqual([
      { version: "v1", agreedAt: T0, withdrawnAt: at(DAY_MS) },
      { version: "v1", agreedAt: at(2 * DAY_MS), withdrawnAt: at(3 * DAY_MS) },
    ]);
    // AI 동의 줄은 건드리지 않는다
    expect(
      await test.db
        .select({ withdrawnAt: consentRecords.withdrawnAt })
        .from(consentRecords)
        .where(
          and(eq(consentRecords.userId, X), eq(consentRecords.kind, "ai")),
        ),
    ).toEqual([{ withdrawnAt: null }]);
  });
});

describe("B3-40 후속 (가): 시험 버전은 E2E 서버에서만 받는다 (가짜 AI 대본과 같은 막음)", () => {
  const E2E_SERVER = {
    E2E_TODAY: "2026-12-07",
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54329/postgres",
  };

  it("E2E 서버: 시험 버전을 받고, 지금 버전이 없으면(B3-47 전) 시험 버전을 알린다", () => {
    setVersions("storage", [], null);
    setVersions("ai", [], null);
    for (const kind of ["body_storage", "body_ai"] as const) {
      expect(bodyConsentVersions(kind, E2E_SERVER)).toEqual({
        accepted: ["e2e-test"],
        current: "e2e-test",
      });
    }
  });

  it("E2E 서버라도 실제 지금 버전이 있으면(B3-47 뒤) 그것을 알리고 시험 버전도 받는다", () => {
    expect(bodyConsentVersions("body_storage", E2E_SERVER)).toEqual({
      accepted: ["v1", "e2e-test"],
      current: "v1",
    });
  });

  it.each([
    ["운영 (Vercel)", { ...E2E_SERVER, VERCEL: "1", VERCEL_ENV: "production" }],
    [
      "개발 서버 (.env.local의 Supabase 주소, 오늘 고정 없음)",
      {
        DATABASE_URL:
          "postgresql://postgres.dev:pw@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres",
      },
    ],
    [
      "오늘 고정만 있고 DB가 Supabase",
      {
        E2E_TODAY: "2026-12-07",
        DATABASE_URL:
          "postgresql://postgres.dev:pw@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres",
      },
    ],
    [
      "E2E 로컬 DB지만 오늘 고정 없음",
      { DATABASE_URL: E2E_SERVER.DATABASE_URL },
    ],
    ["환경 변수 없음", {}],
  ])("%s → 시험 버전을 받지 않는다", (_name, env) => {
    setVersions("storage", [], null);
    for (const kind of ["body_storage", "body_ai"] as const) {
      const versions = bodyConsentVersions(kind, env);
      expect(versions.accepted).not.toContain("e2e-test");
      expect(versions.current).not.toBe("e2e-test");
    }
    expect(bodyConsentVersions("body_storage", env)).toEqual({
      accepted: [],
      current: null,
    });
  });
});
