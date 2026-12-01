import { describe, expect, it, vi } from "vitest";
import { unlockAi } from "../../../../data/ai-lock.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-16 AI 잠금: 잠금 풀기와 상태. 실제 route.ts를 부른다 (docs/api-v2.md 7.1, 9장).
// 비밀 코드는 테스트 안에서만 만든 값이다 (저장소에 실제 코드는 없다, 5번).

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");
const { GET: STATUS } = await import("../status/route.ts");

const CODE = "test-code-abcdefghijklmnopqrstuvwx";
const NEW_CODE = "test-code-changed-0123456789abcdef";

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

function unlock(code: unknown) {
  return POST(jsonRequest("POST", "/api/ai-lock/unlock", { code }));
}

async function statusWith(unlockKey: string | null) {
  const response = await STATUS(
    apiRequest(
      "GET",
      "/api/ai-lock/status",
      unlockKey === null ? {} : { Authorization: `Bearer ${unlockKey}` },
    ),
  );
  expect(response.status).toBe(200);
  return response.json();
}

async function unlockKeyOfCode(code: string): Promise<string> {
  const body = await (await unlock(code)).json();
  if (!body.ok) throw new Error(`풀려야 한다: ${JSON.stringify(body)}`);
  return body.unlockKey;
}

function quiet() {
  vi.spyOn(console, "info").mockImplementation(() => {});
}

describe("B2-16 1번: 잠금 풀기", () => {
  it("틀린 코드면 거절 사유 wrong_code가 200으로 온다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();

    const response = await unlock("wrong-code");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: false, reason: "wrong_code" });
  });

  it("맞는 코드면 성공하고 앱이 이후 요청에 쓸 값(unlockKey)을 받는다. 그 값으로 상태를 물으면 풀려 있다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();

    const body = await (await unlock(CODE)).json();

    expect(body).toEqual({
      ok: true,
      unlockKey: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(body.unlockKey).not.toContain(CODE);
    expect(await statusWith(body.unlockKey)).toEqual({
      ok: true,
      unlocked: true,
    });
  });

  it("코드가 글자가 아니면 틀린 코드로 센다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();

    expect(await (await unlock(12345)).json()).toEqual({
      ok: false,
      reason: "wrong_code",
    });
  });

  it("값 없이 상태를 물으면 잠겨 있다 (거절이 아니다)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);

    expect(await statusWith(null)).toEqual({ ok: true, unlocked: false });
    expect(await statusWith("not-a-key")).toEqual({
      ok: true,
      unlocked: false,
    });
  });

  it("서버에 코드가 비면 잠금 풀기는 서버 오류가 아니라 200 not_configured이고, 어떤 값도 풀려 있지 않다 (B2-16 8번)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    const key = await unlockKeyOfCode(CODE);
    vi.stubEnv("AI_LOCK_CODE", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await unlock(CODE);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "not_configured",
    });
    expect(await statusWith(key)).toEqual({ ok: true, unlocked: false });
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);

    const response = await POST(
      new Request("http://localhost/api/ai-lock/unlock", {
        method: "POST",
        body: JSON.stringify({ code: CODE }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-16 3·4번: 풀린 상태가 이어지는 동안과 코드를 바꾼 뒤 (v2 Q24·Q26)", () => {
  it("3번: 한 번 받은 값은 만료가 없다 (며칠 뒤에도 같은 값이 풀려 있다)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    const key = await unlockKeyOfCode(CODE);

    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-30T00:00:00Z"),
    });
    try {
      expect(await statusWith(key)).toEqual({ ok: true, unlocked: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("4번: 서버의 코드를 바꾸면 옛 값은 잠기고, 새 코드로 다시 풀면 통과한다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    const oldKey = await unlockKeyOfCode(CODE);

    vi.stubEnv("AI_LOCK_CODE", NEW_CODE);

    expect(await statusWith(oldKey)).toEqual({ ok: true, unlocked: false });
    expect(await (await unlock(CODE)).json()).toEqual({
      ok: false,
      reason: "wrong_code",
    });
    const newKey = await unlockKeyOfCode(NEW_CODE);
    expect(newKey).not.toBe(oldKey);
    expect(await statusWith(newKey)).toEqual({ ok: true, unlocked: true });
  });
});

describe("B2-16 7번 (Q-API6): 10분 안에 10번 틀리면 맞는 코드도 거절한다", () => {
  const start = new Date("2026-12-02T03:00:00Z");
  const minutesLater = (minutes: number) =>
    new Date(start.getTime() + minutes * 60_000);

  it("9번 틀린 뒤에는 맞는 코드로 풀린다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    for (let i = 0; i < 9; i += 1) {
      await unlockAi({ code: "wrong" }, test.db, { now: minutesLater(i) });
    }

    expect(
      await unlockAi({ code: CODE }, test.db, { now: minutesLater(9) }),
    ).toMatchObject({ ok: true });
  });

  it("10번 틀린 뒤 이어서 맞는 코드로 부르면 too_many_attempts(API에서는 429)가 오고, 10분이 지난 뒤에는 풀린다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    for (let i = 0; i < 10; i += 1) {
      expect(
        await unlockAi({ code: "wrong" }, test.db, {
          now: minutesLater(i / 2),
        }),
      ).toEqual({ ok: false, reason: "wrong_code" });
    }

    expect(
      await unlockAi({ code: CODE }, test.db, { now: minutesLater(5) }),
    ).toEqual({ ok: false, reason: "too_many_attempts" });
    // 서버 시계로 부르는 실제 route.ts도 같다: 방금 남은 실패 기록이 그대로 걸린다
    vi.useFakeTimers({ toFake: ["Date"], now: minutesLater(6) });
    try {
      const response = await unlock(CODE);
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "too_many_attempts",
      });
    } finally {
      vi.useRealTimers();
    }

    // 첫 실패(0분)부터 10분이 지나면 창 안의 실패가 10번보다 적어진다
    expect(
      await unlockAi({ code: CODE }, test.db, { now: minutesLater(10.1) }),
    ).toMatchObject({ ok: true });
  });

  it("멈춘 동안의 시도는 실패로 세지 않는다 (막힌 시간이 늘어나지 않는다)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    for (let i = 0; i < 10; i += 1) {
      await unlockAi({ code: "wrong" }, test.db, { now: minutesLater(0) });
    }
    for (let i = 0; i < 5; i += 1) {
      await unlockAi({ code: "wrong" }, test.db, { now: minutesLater(5) });
    }

    expect(
      await unlockAi({ code: CODE }, test.db, { now: minutesLater(10.1) }),
    ).toMatchObject({ ok: true });
  });

  it("그동안 이미 푼 기기의 AI 사용(unlockKey 검사)은 거절되지 않는다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    const key = await unlockKeyOfCode(CODE);
    for (let i = 0; i < 10; i += 1) {
      await unlockAi({ code: "wrong" }, test.db);
    }

    expect(await (await unlock(CODE)).json()).toEqual({
      ok: false,
      reason: "too_many_attempts",
    });
    expect(await statusWith(key)).toEqual({ ok: true, unlocked: true });
  });
});

describe("B2-16 8번 (구현 뒤 추가된 조건, 경계)", () => {
  const start = new Date("2026-12-02T03:00:00Z");
  const at = (milliseconds: number) => new Date(start.getTime() + milliseconds);
  const MINUTE = 60_000;

  it("10번째 틀림까지는 wrong_code이고, 그 뒤(11번째)부터 틀린 코드도 맞는 코드도 too_many_attempts다", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    for (let i = 1; i <= 10; i += 1) {
      expect(
        await unlockAi({ code: `wrong-${i}` }, test.db, { now: at(i * 1000) }),
      ).toEqual({ ok: false, reason: "wrong_code" });
    }
    for (const code of ["wrong-11", CODE]) {
      expect(await unlockAi({ code }, test.db, { now: at(11_000) })).toEqual({
        ok: false,
        reason: "too_many_attempts",
      });
    }
  });

  it("창의 끝: 첫 틀림에서 정확히 10분인 때는 아직 세고(멈춤), 10분이 1밀리초 지나면 세지 않는다(풀림)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    // 첫 틀림은 0분, 나머지 9번은 5분에
    await unlockAi({ code: "wrong" }, test.db, { now: at(0) });
    for (let i = 0; i < 9; i += 1) {
      await unlockAi({ code: "wrong" }, test.db, { now: at(5 * MINUTE) });
    }

    expect(
      await unlockAi({ code: CODE }, test.db, { now: at(10 * MINUTE) }),
    ).toEqual({ ok: false, reason: "too_many_attempts" });
    expect(
      await unlockAi({ code: CODE }, test.db, { now: at(10 * MINUTE + 1) }),
    ).toMatchObject({ ok: true });
  });

  it.each([
    ["앞뒤 공백", `  ${CODE}  `],
    ["끝 줄바꿈(붙여 넣기)", `${CODE}\n`],
    ["앞 탭", `\t${CODE}`],
  ])(
    "%s이 붙은 맞는 코드는 풀린다 (앞뒤 공백을 떼고 비교)",
    async (_label, code) => {
      vi.stubEnv("AI_LOCK_CODE", CODE);
      quiet();
      const expected = await unlockKeyOfCode(CODE);

      expect(await (await unlock(code)).json()).toEqual({
        ok: true,
        unlockKey: expected,
      });
    },
  );

  it("가운데 공백이 낀 코드와 대소문자만 다른 코드는 틀린 코드다 (대소문자를 구분한다)", async () => {
    vi.stubEnv("AI_LOCK_CODE", CODE);
    quiet();
    const middle = `${CODE.slice(0, 5)} ${CODE.slice(5)}`;

    for (const code of [CODE.toUpperCase(), middle]) {
      expect(await (await unlock(code)).json()).toEqual({
        ok: false,
        reason: "wrong_code",
      });
    }
  });

  it("서버 코드 끝에 줄바꿈이 딸려 들어가 있어도(Vercel에 붙여 넣기) 그 코드로 풀리고, 받은 값으로 AI 잠금 검사를 통과한다", async () => {
    vi.stubEnv("AI_LOCK_CODE", `${CODE}\n`);
    quiet();

    const body = await (await unlock(CODE)).json();

    expect(body).toMatchObject({ ok: true });
    expect(await statusWith(body.unlockKey)).toEqual({
      ok: true,
      unlocked: true,
    });
  });

  it.each([
    ["없음", undefined],
    ["빈 값", ""],
    ["공백뿐", "   "],
  ])(
    "서버 코드가 %s이면 어떤 코드로도 풀리지 않고 200 not_configured다. 틀린 시도로 세지 않아, 코드를 넣은 뒤 바로 풀린다",
    async (_label, value) => {
      vi.stubEnv("AI_LOCK_CODE", value);
      quiet();
      vi.spyOn(console, "warn").mockImplementation(() => {});

      for (const code of [CODE, "", "   ", value ?? "x"]) {
        for (let i = 0; i < 6; i += 1) {
          const response = await unlock(code);
          expect(response.status).toBe(200);
          expect(await response.json()).toEqual({
            ok: false,
            reason: "not_configured",
          });
        }
      }
      expect(await statusWith("")).toEqual({ ok: true, unlocked: false });

      vi.stubEnv("AI_LOCK_CODE", CODE);
      expect(await (await unlock(CODE)).json()).toMatchObject({ ok: true });
    },
  );
});
