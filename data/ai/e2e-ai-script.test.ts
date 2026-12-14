import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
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
import { LOCAL_E2E_DATABASE_URL } from "../../db/e2e/local-target.ts";
import { aiUsage } from "../../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import { CONVERSATION_FEATURE } from "../../domain/conversation.ts";
import type { Weekday } from "../../domain/settings.ts";
import {
  AssistantModelError,
  createAssistantProposal,
  createAssistantTurn,
} from "../assistant/proposal.ts";
import { connectAppDb } from "../testing/app-db-mock.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import {
  E2E_AI_SCRIPT_ENV,
  E2E_FAKE_AI_MODEL,
  e2eAiModels,
  isE2eAiAllowed,
  MAX_SCRIPT_DELAY_MS,
} from "./e2e-ai-script.ts";
import { MAX_STRICT_TOOLS } from "./tool-limits.ts";

// E2E 서버의 가짜 AI (앱 Maestro 흐름용). 실제 AI 호출 없음.

// 가짜 AI가 남기는 사용량(B3-60)을 보려고 앱의 DB 자리에 테스트 DB를 붙인다
vi.mock(
  "../../db/client.ts",
  async () => (await import("../testing/app-db-mock.ts")).appDbMock,
);

const SAMPLE = new URL("../../e2e/ai-scripts/sample.json", import.meta.url)
  .pathname;

const E2E_ENV = {
  [E2E_AI_SCRIPT_ENV]: SAMPLE,
  E2E_TODAY: "2026-12-06",
  DATABASE_URL: LOCAL_E2E_DATABASE_URL,
};

describe("켜지는 조건 (운영·개발에서는 켜지지 않는다)", () => {
  it("환경 변수가 없거나 비었으면 null (실제 AI)", () => {
    expect(e2eAiModels({})).toBeNull();
    expect(e2eAiModels({ ...E2E_ENV, [E2E_AI_SCRIPT_ENV]: " " })).toBeNull();
  });

  it("E2E 서버(Vercel 아님, E2E_TODAY, DB 127.0.0.1:54329)면 켜진다", () => {
    expect(isE2eAiAllowed(E2E_ENV)).toBe(true);
    expect(e2eAiModels(E2E_ENV)).not.toBeNull();
  });

  it.each([
    ["Vercel", { VERCEL: "1" }],
    ["Vercel 환경 이름", { VERCEL_ENV: "production" }],
    ["오늘 고정 없음", { E2E_TODAY: undefined }],
    [
      "개발용 Supabase DB",
      {
        DATABASE_URL:
          "postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres",
      },
    ],
    [
      "localhost(이름)",
      { DATABASE_URL: "postgresql://e2e@localhost:54329/postgres" },
    ],
    ["다른 포트", { DATABASE_URL: "postgresql://e2e@127.0.0.1:5432/postgres" }],
    ["DB 주소 없음", { DATABASE_URL: undefined }],
  ])(
    "%s이면 켜지 않고 오류를 던진다 (조용히 실제 AI로 가지 않는다)",
    (_label, change) => {
      const env = { ...E2E_ENV, ...change };
      expect(isE2eAiAllowed(env)).toBe(false);
      expect(() => e2eAiModels(env)).toThrow(/E2E 서버/);
    },
  );
});

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

describe("대본으로 도는 흐름 (실제 할 일 목록·미리 보기·초안)", () => {
  let test: TestDatabase;
  let dir: string;

  beforeAll(async () => {
    test = await createSeededDatabase();
    connectAppDb(test.db);
    dir = mkdtempSync(join(tmpdir(), "jipbap-e2e-ai-"));
  });
  beforeEach(async () => {
    await restoreSeededState(test);
    await insertWeekPlan(test.db, { weekStart: "2026-12-07", days: DAYS });
  });
  afterAll(async () => {
    connectAppDb(undefined);
    await test.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** 그 사람의 사용량 줄 (종류, 모델, 토큰). */
  async function usageRows() {
    const rows = await test.db
      .select({
        kind: aiUsage.kind,
        model: aiUsage.model,
        inputTokens: aiUsage.inputTokens,
        outputTokens: aiUsage.outputTokens,
      })
      .from(aiUsage)
      .where(eq(aiUsage.userId, TEST_OWNER))
      .orderBy(aiUsage.id);
    return rows;
  }

  it("B3-60 1·3번: 대본이 답할 때마다 요청 주인의 사용량에 한 줄(실제와 같은 종류, 모델 e2e-fake, 토큰 0). 대본의 실패는 남기지 않는다", async () => {
    const before = (await usageRows()).length;
    await ask("  수요일 저녁 회식, 토요일 점심 외식 ");
    const afterProposal = (await usageRows()).slice(before);
    expect(afterProposal.length).toBeGreaterThan(0);
    expect(
      afterProposal.every(
        (row) =>
          row.kind === "assistant" &&
          row.model === E2E_FAKE_AI_MODEL &&
          row.inputTokens === 0 &&
          row.outputTokens === 0,
      ),
    ).toBe(true);

    const beforeDraft = (await usageRows()).length;
    await ask("닭갈비 추가해 줘");
    expect(
      (await usageRows()).slice(beforeDraft).map((row) => row.kind),
    ).toContain("recipe_draft");

    const beforeFail = (await usageRows()).length;
    const failed = await ask("대본에 없는 문장");
    expect(failed.ok).toBe(false);
    expect((await usageRows()).length).toBe(beforeFail);
  });

  function ask(
    text: string,
    env: Record<string, string | undefined> = E2E_ENV,
  ) {
    const models = e2eAiModels(env);
    if (models === null) throw new Error("켜져야 한다");
    return createAssistantProposal(
      { text, viewedWeek: "2026-12-07", selectedDay: null },
      {
        userId: TEST_OWNER,
        db: test.db,
        today: "2026-12-06",
        seed: () => 7,
        ...models,
      },
    );
  }

  it('대표 대본 "수요일 저녁 회식, 토요일 점심 외식": 고르기 줄, 외식 줄, 나머지 새로 짜기 줄', async () => {
    const result = await ask("  수요일 저녁 회식, 토요일 점심 외식 ");
    if (!result.ok || !("proposal" in result))
      throw new Error("목록이어야 한다");
    expect(
      result.proposal.lines.map((line) => [
        line.preview.action.type,
        line.notices,
      ]),
    ).toEqual([
      ["mark_meal_out", ["choose_out_kind"]],
      ["mark_meal_out", []],
      ["regenerate_week", ["swapped_meals_may_change", "keeps_out_meals"]],
    ]);
    expect(result.proposal.notes).toEqual([]);
  });

  it('"닭갈비 추가해 줘"는 대본의 초안 답으로 레시피 폼 초안이 온다', async () => {
    const result = await ask("닭갈비 추가해 줘");
    if (!result.ok || !("recipeDraft" in result))
      throw new Error("초안이어야 한다");
    expect(result.recipeDraft.input).toMatchObject({
      name: "닭갈비 + 밥",
      slot: "dinner",
    });
  });

  it("대화 대본 (B3-38, e2e/ai-scripts/b3-38.json): 첫 문장은 되묻기, 이어 말한 문장은 앞 턴 뒤의 그 문장으로 찾아 할 일 목록", async () => {
    const env = {
      ...E2E_ENV,
      [E2E_AI_SCRIPT_ENV]: new URL(
        "../../e2e/ai-scripts/b3-38.json",
        import.meta.url,
      ).pathname,
    };
    const models = e2eAiModels(env);
    if (models === null) throw new Error("켜져야 한다");
    const deps = {
      userId: TEST_OWNER,
      db: test.db,
      today: "2026-12-06",
      seed: () => 7,
      ...models,
    };
    const base = {
      viewedWeek: "2026-12-07",
      selectedDay: null,
      features: [CONVERSATION_FEATURE],
    };
    expect(
      await createAssistantTurn(
        { ...base, text: "다음 주에 외식 하나 넣어 줘" },
        deps,
      ),
    ).toEqual({
      ok: true,
      clarification: { question: "다음 주 무슨 요일 어느 끼니에 외식할까요?" },
    });
    const second = await createAssistantTurn(
      {
        ...base,
        text: "목요일 저녁",
        history: [
          {
            userText: "다음 주에 외식 하나 넣어 줘",
            shownText: "다음 주 무슨 요일 어느 끼니에 외식할까요?",
          },
        ],
      },
      deps,
    );
    if (!second.ok || !("proposal" in second))
      throw new Error("목록이어야 한다");
    expect(
      second.proposal.lines.map((line) => line.preview.action.type),
    ).toEqual(["mark_meal_out", "regenerate_week"]);
  });

  it("대본에 없는 문장과 fail 항목은 ai_failed다", async () => {
    expect(await ask("대본에 없는 말")).toEqual({
      ok: false,
      reason: "ai_failed",
    });
    expect(await ask("AI 실패 흉내")).toEqual({
      ok: false,
      reason: "ai_failed",
    });
  });

  it("대본은 부를 때마다 다시 읽는다 (서버를 다시 띄우지 않고 고칠 수 있다). 형식이 틀리면 알려 준다", async () => {
    const path = join(dir, "script.json");
    writeFileSync(
      path,
      JSON.stringify({ proposals: [{ text: "말", turns: [[]] }] }),
    );
    const env = { ...E2E_ENV, [E2E_AI_SCRIPT_ENV]: path };
    expect(await ask("말", env)).toMatchObject({ ok: true });
    writeFileSync(path, JSON.stringify({ proposals: [{ texts: "말" }] }));
    await expect(ask("말", env)).rejects.toThrow(/대본 형식이 틀렸습니다/);
  });
});

describe("API 한도 (BUG-NA-1): 가짜 AI도 실제 API처럼 strict 도구 한도를 넘으면 실패한다", () => {
  function strictTools(count: number): Anthropic.Tool[] {
    return Array.from({ length: count }, (_, index) => ({
      name: `tool_${index}`,
      description: "",
      input_schema: { type: "object" as const, properties: {} },
      strict: true,
    }));
  }

  function askWith(tools: Anthropic.Tool[]) {
    const models = e2eAiModels(E2E_ENV);
    if (models === null) throw new Error("켜져야 한다");
    return models.askModel({
      userId: TEST_OWNER,
      system: "",
      tools,
      messages: [
        { role: "user", content: "문장: 수요일 저녁 회식, 토요일 점심 외식" },
      ],
    });
  }

  it("strict 도구 20개면 대본대로 답한다", async () => {
    const reply = await askWith(strictTools(MAX_STRICT_TOOLS));
    expect(reply.stopReason).toBe("tool_use");
  });

  it("strict 도구 21개면 AssistantModelError (실제 API의 400 → ai_failed)", async () => {
    await expect(
      askWith(strictTools(MAX_STRICT_TOOLS + 1)),
    ).rejects.toBeInstanceOf(AssistantModelError);
  });
});

describe("사진 판독 대본 photoReads (묶음 바 B3-70, F3-65 Maestro용)", () => {
  const dir = mkdtempSync(join(tmpdir(), "e2e-photo-"));
  const path = join(dir, "photo.json");
  const label = {
    isNutritionLabel: true,
    kcal: 120,
    carbG: 3,
    proteinG: 24,
    fatG: 1.5,
    basisText: "100 g",
    basisWeightAmount: 100,
    basisWeightUnit: "g",
    basisCountAmount: null,
    basisCountUnit: null,
  };
  writeFileSync(
    path,
    JSON.stringify({
      photoReads: [
        { unit: "개", fail: true },
        { unit: "ml", output: null },
        { output: label },
      ],
    }),
  );
  const env = { ...E2E_ENV, [E2E_AI_SCRIPT_ENV]: path };
  const request = (unit: "g" | "ml" | "개") => ({
    userId: TEST_OWNER,
    system: "",
    prompt: "",
    unit,
    image: { mediaType: "image/jpeg" as const, base64: "" },
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("단위가 맞는 첫 항목(단위 없는 항목은 아무 단위)을 쓴다", async () => {
    const models = e2eAiModels(env);
    expect(await models?.askPhotoModel(request("g"))).toEqual(label);
    expect(await models?.askPhotoModel(request("ml"))).toBeNull();
    await expect(models?.askPhotoModel(request("개"))).rejects.toBeInstanceOf(
      AssistantModelError,
    );
  });

  it("photoReads가 없는 옛 대본도 읽히고, 사진 판독은 AI 실패다", async () => {
    const models = e2eAiModels(E2E_ENV);
    await expect(models?.askPhotoModel(request("g"))).rejects.toBeInstanceOf(
      AssistantModelError,
    );
  });
});

describe('대본 항목의 delayMs (F3-65 60.3 "읽는 중" 화면을 Maestro로 찍기)', () => {
  const dir = mkdtempSync(join(tmpdir(), "e2e-delay-"));
  const path = join(dir, "delay.json");
  const DELAY = 300;
  const label = {
    isNutritionLabel: true,
    kcal: 120,
    carbG: 3,
    proteinG: 24,
    fatG: 1.5,
    basisText: "100 g",
    basisWeightAmount: 100,
    basisWeightUnit: "g",
    basisCountAmount: null,
    basisCountUnit: null,
  };
  writeFileSync(
    path,
    JSON.stringify({
      proposals: [
        { text: "천천히", delayMs: DELAY, turns: [[]] },
        { text: "천천히 실패", delayMs: DELAY, fail: true },
      ],
      photoReads: [
        { unit: "g", delayMs: DELAY, output: label },
        { unit: "ml", output: label },
      ],
    }),
  );
  const env = { ...E2E_ENV, [E2E_AI_SCRIPT_ENV]: path };
  const photo = (unit: "g" | "ml") => ({
    userId: TEST_OWNER,
    system: "",
    prompt: "",
    unit,
    image: { mediaType: "image/jpeg" as const, base64: "" },
  });
  const sentence = (text: string) => ({
    userId: TEST_OWNER,
    system: "",
    tools: [],
    messages: [{ role: "user" as const, content: `문장: ${text}` }],
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** 걸린 시간(ms)과 결과. setTimeout은 1ms쯤 일찍 깨기도 해서 비교에 여유 5ms를 둔다. */
  async function timed<T>(run: () => Promise<T>) {
    const start = performance.now();
    const settled = await run().then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    return { ms: performance.now() - start, settled };
  }

  it("사진 판독: delayMs가 있는 항목은 그만큼 기다린 뒤 답한다", async () => {
    const models = e2eAiModels(env);
    if (models === null) throw new Error("켜져야 한다");
    const slow = await timed(() => models.askPhotoModel(photo("g")));
    expect(slow.ms).toBeGreaterThanOrEqual(DELAY - 5);
    expect(slow.settled).toEqual({ ok: true, value: label });
  });

  it("대화: 답도 실패(fail)도 delayMs만큼 기다린 뒤에 온다", async () => {
    const models = e2eAiModels(env);
    if (models === null) throw new Error("켜져야 한다");
    const reply = await timed(() => models.askModel(sentence("천천히")));
    expect(reply.ms).toBeGreaterThanOrEqual(DELAY - 5);
    expect(reply.settled.ok).toBe(true);
    const failed = await timed(() => models.askModel(sentence("천천히 실패")));
    expect(failed.ms).toBeGreaterThanOrEqual(DELAY - 5);
    expect(failed.settled.ok).toBe(false);
  });

  it(`delayMs는 0~${MAX_SCRIPT_DELAY_MS}의 정수만 받는다 (넘으면 대본 형식 오류)`, async () => {
    const badPath = join(dir, "bad.json");
    for (const delayMs of [-1, 1.5, MAX_SCRIPT_DELAY_MS + 1]) {
      writeFileSync(
        badPath,
        JSON.stringify({ photoReads: [{ delayMs, output: label }] }),
      );
      const models = e2eAiModels({ ...E2E_ENV, [E2E_AI_SCRIPT_ENV]: badPath });
      await expect(models?.askPhotoModel(photo("g"))).rejects.toThrow(
        /대본 형식이 틀렸습니다/,
      );
    }
  });

  it("E2E 전용: 대본 변수가 없으면 가짜 AI 자체가 없고(실제 AI 길, 기다림 없음), E2E 서버가 아니면 기다리기 전에 바로 오류다", () => {
    expect(e2eAiModels({ ...env, [E2E_AI_SCRIPT_ENV]: undefined })).toBeNull();
    for (const change of [
      { VERCEL: "1" },
      { E2E_TODAY: undefined },
      {
        DATABASE_URL:
          "postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres",
      },
    ]) {
      const start = performance.now();
      expect(() => e2eAiModels({ ...env, ...change })).toThrow(/E2E 서버/);
      expect(performance.now() - start).toBeLessThan(DELAY);
    }
  });

  it("E2E 전용: 서버 코드(app/·data/) 가운데 delayMs를 읽는 곳은 이 가짜 AI 파일 하나다", () => {
    const root = new URL("../../", import.meta.url).pathname;
    const users = ["app", "data"].flatMap((top) =>
      readdirSync(join(root, top), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
        .map((file) => join(top, file))
        .filter((file) =>
          readFileSync(join(root, file), "utf8").includes("delayMs"),
        ),
    );
    expect(users).toEqual([join("data", "ai", "e2e-ai-script.ts")]);
  });
});
