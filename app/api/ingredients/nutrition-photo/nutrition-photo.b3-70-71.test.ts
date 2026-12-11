import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  countAllTableRows,
  readAiUsageKinds,
} from "../../../../data/testing/account-rows.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import type { PhotoNutritionModelOutput } from "../../../../domain/photo-nutrition.ts";
import {
  apiRequest,
  jsonRequest,
} from "../../_shared/testing/route-request.ts";

// 묶음 바 B3-70 사진 판독 주소와 B3-71 1단계 동의 (docs/api-v3.md 15장, design-v3 60.5·60.7, ★ 팀 기본값 8·13).
// Claude 클라이언트 자리만 가짜다: 실제 판독 함수(data/ai/photo-nutrition-model.ts)가 돌고 AI 사용량을 남긴다.
// 실제 AI·실제 포장지 사진은 부르지 않는다 (api-v3 15.7).

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const claude = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock("../../../../data/ai/claude.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  hasAiKey: () => true,
  getClaudeClient: () => ({ messages: { parse: claude.parse } }),
}));

// 다른 AI 기능(대화 입력)이 옛 버전 동의로 되는지 보려고 대화 모델도 가짜로 둔다
const askAssistant = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askAssistant,
}));

const photoRoute = await import("./route.ts");
const consentRoute = await import("../../me/ai-consent/route.ts");
const meRoute = await import("../../me/route.ts");
const proposalsRoute = await import("../../assistant/proposals/route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-11" });

const OLD = "2026-12-07";
const NEW = "2026-12-11";

/** 위치 정보(APP1 Exif)가 든 아주 작은 JPEG 모양. 서버는 그림을 풀지 않으므로 표시 구조만 맞으면 된다. */
const GPS = "GPS 37.5665N 126.9780E";
function jpegWithExif(): Buffer {
  const segment = (marker: number, payload: Buffer) =>
    Buffer.concat([
      Buffer.from([
        0xff,
        marker,
        (payload.length + 2) >> 8,
        (payload.length + 2) & 0xff,
      ]),
      payload,
    ]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from("JFIF\0")),
    segment(0xe1, Buffer.from(`Exif\0\0${GPS}`)),
    segment(0xda, Buffer.from([1, 2])),
    Buffer.from([0x11, 0x22, 0xff, 0xd9]),
  ]);
}
const PHOTO = jpegWithExif().toString("base64");

const LABEL: PhotoNutritionModelOutput = {
  isNutritionLabel: true,
  kcal: 120,
  carbG: 3,
  proteinG: 24,
  fatG: 1.5,
  basisText: "1회 제공량(1스쿱 30 g)",
  basisWeightAmount: 30,
  basisWeightUnit: "g",
  basisCountAmount: 1,
  basisCountUnit: "스쿱",
};

function aiReply(
  output: PhotoNutritionModelOutput | null,
  stopReason = "end_turn",
) {
  return {
    stop_reason: stopReason,
    parsed_output: output,
    usage: { input_tokens: 1600, output_tokens: 300 },
  };
}

function readPhoto(
  body: unknown = {
    unit: "스쿱",
    photo: { mediaType: "image/jpeg", base64: PHOTO },
  },
  headers: Record<string, string> = {},
) {
  return photoRoute.POST(
    jsonRequest("POST", "/api/ingredients/nutrition-photo", body, headers),
  );
}

function agree(version: string, headers: Record<string, string> = {}) {
  return consentRoute.POST(
    jsonRequest("POST", "/api/me/ai-consent", { version }, headers),
  );
}

async function aiConsentOf(headers: Record<string, string> = {}) {
  const response = await meRoute.GET(apiRequest("GET", "/api/me", headers));
  return (await response.json()).me.aiConsent;
}

function ask(headers: Record<string, string> = {}) {
  return proposalsRoute.POST(
    jsonRequest(
      "POST",
      "/api/assistant/proposals",
      {
        text: "목요일 저녁 뭐야?",
        viewedWeek: "2026-12-14",
        selectedDay: null,
      },
      headers,
    ),
  );
}

/** AI 켜짐 + 그 버전에만 동의. test.enableAi는 지금 보여 줄 버전(옛것)에 동의해 둔다. */
async function enableAiWith(version: string | null) {
  await test.enableAi();
  await consentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent"));
  if (version !== null) expect((await agree(version)).status).toBe(200);
}

beforeEach(() => {
  claude.parse.mockReset();
  claude.parse.mockResolvedValue(aiReply(LABEL));
  askAssistant.mockReset();
  askAssistant.mockResolvedValue({
    stopReason: "tool_use",
    content: [
      {
        type: "tool_use",
        id: "t",
        name: "answer_question",
        input: { text: "네" },
      },
    ],
    toolUses: [{ id: "t", name: "answer_question", input: { text: "네" } }],
  });
});

describe("B3-70 5번·B3-71 2번: AI 꺼짐·동의 전·옛 버전에만 동의면 거절되고 AI에 닿지 않는다", () => {
  it("AI 꺼짐 → 403 ai_disabled", async () => {
    const response = await readPhoto();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, reason: "ai_disabled" });
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("AI 켜짐, 동의 전(거둠) → 403 ai_consent_required", async () => {
    await enableAiWith(null);
    const response = await readPhoto();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "ai_consent_required",
    });
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("2026-12-07에만 동의 → 403 ai_reconsent_required. 대화 입력은 그대로 된다 (★13)", async () => {
    await enableAiWith(OLD);
    const response = await readPhoto();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "ai_reconsent_required",
    });
    expect(claude.parse).not.toHaveBeenCalled();

    const other = await ask();
    expect(other.status).toBe(200);
    expect((await other.json()).ok).toBe(true);
    expect(askAssistant).toHaveBeenCalledTimes(1);
  });

  it("거절이면 본문을 보지 않는다: 크기를 넘는 본문도 413이 아니라 403", async () => {
    await enableAiWith(OLD);
    const response = await readPhoto({
      unit: "g",
      photo: { mediaType: "image/jpeg", base64: "A".repeat(4_400_000) },
    });
    expect(response.status).toBe(403);
  });
});

describe("B3-71 3번: 새 문구(2026-12-11)로 동의하면 새 버전으로 기록되고 사진 판독이 된다", () => {
  it("동의 → /api/me agreedVersion 2026-12-11, required false, 보여 줄 버전은 아직 2026-12-07 → 판독 200", async () => {
    await enableAiWith(OLD);
    expect(await aiConsentOf()).toEqual({
      required: false,
      version: OLD,
      agreedVersion: OLD,
    });

    expect((await agree(NEW)).status).toBe(200);
    expect(await aiConsentOf()).toEqual({
      required: false,
      version: OLD,
      agreedVersion: NEW,
    });

    const response = await readPhoto();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      result: "read",
      read: { kcal: 120, proteinG: 24, carbG: 3, fatG: 1.5 },
      label: {
        text: "1회 제공량(1스쿱 30 g)",
        weight: { amount: 30, unit: "g" },
        count: { amount: 1, unit: "스쿱" },
      },
      ingredientBasis: { amount: 1, unit: "스쿱" },
      conversion: "same",
      values: { kcal: 120, proteinG: 24, carbG: 3, fatG: 1.5 },
    });
    // 대화도 그대로 된다
    expect((await ask()).status).toBe(200);
  });

  it("빌드 8이 다른 기기에서 옛 버전을 나중에 보내도 agreedVersion은 가장 새 버전이고 사진은 된다", async () => {
    await enableAiWith(NEW);
    await agree(OLD);
    expect((await aiConsentOf()).agreedVersion).toBe(NEW);
    expect((await readPhoto()).status).toBe(200);
  });

  it("처음(동의 기록 없음)·거둔 뒤에는 agreedVersion null", async () => {
    expect(await aiConsentOf()).toEqual({
      required: true,
      version: OLD,
      agreedVersion: null,
    });
    await enableAiWith(NEW);
    await consentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent"));
    expect(await aiConsentOf()).toEqual({
      required: true,
      version: OLD,
      agreedVersion: null,
    });
    expect((await readPhoto()).status).toBe(403);
  });
});

describe("B3-70 1·3·6번: 판독 — AI에는 정보를 뗀 사진을, 결과는 서버가 환산, 사용량은 photo_read", () => {
  beforeEach(async () => {
    await enableAiWith(NEW);
  });

  it("AI로 간 사진에 위치 정보(Exif)가 없고, 재료 단위가 프롬프트에 든다. 도구는 주지 않는다", async () => {
    await readPhoto();
    expect(claude.parse).toHaveBeenCalledTimes(1);
    const [request, options] = claude.parse.mock.calls[0] as [
      {
        model: string;
        tools?: unknown;
        messages: {
          content: (
            | { type: "image"; source: { media_type: string; data: string } }
            | { type: "text"; text: string }
          )[];
        }[];
      },
      { timeout: number; maxRetries: number },
    ];
    expect(request.model).toBe("claude-sonnet-5-5");
    expect(request.tools).toBeUndefined();
    const [image, text] = request.messages[0]?.content ?? [];
    expect(image?.type).toBe("image");
    if (image?.type !== "image") throw new Error("사진이 없다");
    expect(image.source.media_type).toBe("image/jpeg");
    const sent = Buffer.from(image.source.data, "base64");
    expect(sent.includes(Buffer.from(GPS))).toBe(false);
    expect(sent.includes(Buffer.from("Exif"))).toBe(false);
    expect(sent.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(text).toEqual({
      type: "text",
      text: expect.stringContaining("재료 단위: 스쿱"),
    });
    expect(options).toEqual({ timeout: 50_000, maxRetries: 0 });
  });

  it("재료 단위가 g이면 서버가 100 g당으로 바꿔 준다 (AI는 30 g 기준 숫자 그대로)", async () => {
    const body = await (
      await readPhoto({
        unit: "g",
        photo: { mediaType: "image/jpeg", base64: PHOTO },
      })
    ).json();
    expect(body).toMatchObject({
      conversion: "converted",
      read: { kcal: 120 },
      values: { kcal: 400, proteinG: 80, carbG: 10, fatG: 5 },
      ingredientBasis: { amount: 100, unit: "g" },
    });
  });

  it("개 단위면 바꿀 수 없어 채울 값 없음, g으로 고르면 채울 수 있다", async () => {
    const body = await (
      await readPhoto({
        unit: "개",
        photo: { mediaType: "image/jpeg", base64: PHOTO },
      })
    ).json();
    expect(body).toMatchObject({
      ok: true,
      result: "read",
      conversion: "not_convertible",
      values: null,
      fillableUnit: "g",
    });
  });

  it("AI 사용량에 photo_read 한 줄 (B3-70 6번)", async () => {
    const before = await readAiUsageKinds(test.db, test.userId);
    await readPhoto();
    expect(await readAiUsageKinds(test.db, test.userId)).toEqual([
      ...before,
      "photo_read",
    ]);
  });

  it("사진도 읽은 값도 저장하지 않는다: 바뀌는 표는 ai_usage 하나뿐 (B3-70 1번, ★8)", async () => {
    const before = await countAllTableRows(test.db);
    expect((await readPhoto()).status).toBe(200);
    const after = await countAllTableRows(test.db);
    expect(after).toEqual({ ...before, ai_usage: (before.ai_usage ?? 0) + 1 });
  });

  it("표가 아님 → 200 unreadable, 일부만 읽음 → 200 partial", async () => {
    claude.parse.mockResolvedValueOnce(
      aiReply({ ...LABEL, isNutritionLabel: false }),
    );
    expect(await (await readPhoto()).json()).toEqual({
      ok: false,
      reason: "unreadable",
    });
    claude.parse.mockResolvedValueOnce(aiReply({ ...LABEL, fatG: null }));
    expect(await (await readPhoto()).json()).toEqual({
      ok: true,
      result: "partial",
      read: { kcal: 120, proteinG: 24, carbG: 3, fatG: null },
    });
  });

  it("AI 거절·형식 오류·서비스 오류 → 200 ai_failed (거절·형식 오류도 사용량은 남는다)", async () => {
    const before = await readAiUsageKinds(test.db, test.userId);
    claude.parse.mockResolvedValueOnce(aiReply(LABEL, "refusal"));
    expect(await (await readPhoto()).json()).toEqual({
      ok: false,
      reason: "ai_failed",
    });
    claude.parse.mockResolvedValueOnce(aiReply(null));
    expect(await (await readPhoto()).json()).toEqual({
      ok: false,
      reason: "ai_failed",
    });
    claude.parse.mockRejectedValueOnce(new Error("시간 넘음"));
    const failed = await readPhoto();
    expect(failed.status).toBe(200);
    expect(await failed.json()).toEqual({ ok: false, reason: "ai_failed" });
    expect(await readAiUsageKinds(test.db, test.userId)).toEqual([
      ...before,
      "photo_read",
      "photo_read",
    ]);
  });
});

describe("B3-70 1번: 사진 형식·크기 (api-v3 15.3)", () => {
  beforeEach(async () => {
    await enableAiWith(NEW);
  });

  it("밝힌 형식과 파일이 다름·JPEG·PNG가 아님·깨진 base64·빈 사진·깨진 JPEG → 200 photo_unsupported, AI 안 부름", async () => {
    const bodies = [
      { mediaType: "image/png", base64: PHOTO },
      {
        mediaType: "image/jpeg",
        base64: Buffer.from("GIF89a....").toString("base64"),
      },
      { mediaType: "image/jpeg", base64: `${PHOTO.slice(0, -4)}*!*!` },
      { mediaType: "image/jpeg", base64: "" },
      {
        mediaType: "image/jpeg",
        base64: Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00]).toString(
          "base64",
        ),
      },
    ];
    for (const photo of bodies) {
      const response = await readPhoto({ unit: "g", photo });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "photo_unsupported",
      });
    }
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("풀어서 3 MiB를 넘는 사진 → photo_unsupported, 본문 4.3 MB를 넘으면 413", async () => {
    const big = Buffer.alloc(3 * 1024 * 1024 + 3);
    big.set([0xff, 0xd8, 0xff]);
    const response = await readPhoto({
      unit: "g",
      photo: { mediaType: "image/jpeg", base64: big.toString("base64") },
    });
    expect(await response.json()).toEqual({
      ok: false,
      reason: "photo_unsupported",
    });
    const tooLarge = await readPhoto({
      unit: "g",
      photo: { mediaType: "image/jpeg", base64: "A".repeat(4_400_000) },
    });
    expect(tooLarge.status).toBe(413);
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("본문 모양이 틀림(단위 없음·분량 없음 단위·모르는 형식·사진 없음) → 400 invalid_input", async () => {
    for (const body of [
      { photo: { mediaType: "image/jpeg", base64: PHOTO } },
      { unit: "none", photo: { mediaType: "image/jpeg", base64: PHOTO } },
      { unit: "g", photo: { mediaType: "image/heic", base64: PHOTO } },
      { unit: "g" },
      { unit: "g", photo: [PHOTO] },
    ]) {
      expect((await readPhoto(body)).status).toBe(400);
    }
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("이 주소만 4.3 MB까지 받는다: 다른 쓰기 주소는 그대로 16 KB", async () => {
    const response = await agree("x".repeat(20_000));
    expect(response.status).toBe(413);
  });
});

describe("B3-71 6번: 두 사용자 — X의 다시 동의·거두기가 Y의 동의 상태를 바꾸지 않는다", () => {
  it("X가 새 버전에 동의하고 거둬도 Y(옛 버전만)는 그대로 ai_reconsent_required", async () => {
    const other = await test.signUpApprovedUser("photo-other@example.com");
    const asOther = { cookie: other.cookie };
    await test.enableAi(other.userId); // Y: 옛 버전(지금 보여 줄 버전)에만 동의
    await enableAiWith(OLD); // X

    expect((await agree(NEW)).status).toBe(200);
    expect((await readPhoto()).status).toBe(200);
    expect(await aiConsentOf(asOther)).toEqual({
      required: false,
      version: OLD,
      agreedVersion: OLD,
    });
    const refused = await readPhoto(undefined, asOther);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({
      ok: false,
      reason: "ai_reconsent_required",
    });

    await consentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent"));
    expect(await aiConsentOf(asOther)).toEqual({
      required: false,
      version: OLD,
      agreedVersion: OLD,
    });
    expect((await readPhoto(undefined, asOther)).status).toBe(403);
    expect(await readAiUsageKinds(test.db, other.userId)).toEqual([]);

    // 거꾸로: Y가 새 버전에 동의해도 거둔 X는 그대로 동의 없음
    expect((await agree(NEW, asOther)).status).toBe(200);
    expect((await readPhoto(undefined, asOther)).status).toBe(200);
    expect(await aiConsentOf()).toEqual({
      required: true,
      version: OLD,
      agreedVersion: null,
    });
    expect((await readPhoto()).status).toBe(403);
  });
});
