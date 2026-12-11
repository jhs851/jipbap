import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertAiConsentRow } from "../../../../data/testing/account-rows.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
} from "../../_shared/testing/route-request.ts";

// 묶음 바 B3-71 4번: 3단계(옛 버전 빼기)를 시험 서버에서 흉내 낸다. 실제 3단계 push는 심바가 1월 빌드를 깐 뒤 따로 허락을 받는다.
// 받는 목록을 ["2026-12-11"] 하나로, 보여 줄 버전을 "2026-12-11"로 바꿔 끼운다 (domain/ai-consent.ts 머리의 3단계).

vi.mock("../../../../domain/ai-consent.ts", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../../../domain/ai-consent.ts")>();
  const versions: readonly string[] = ["2026-12-11"];
  return {
    ...original,
    AI_CONSENT_VERSIONS: versions,
    AI_PHOTO_CONSENT_VERSIONS: versions,
    AI_CONSENT_VERSION: "2026-12-11",
    isAcceptedAiConsentVersion: (version: unknown): version is string =>
      typeof version === "string" && versions.includes(version),
  };
});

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

const askAssistant = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askAssistant,
}));

const photoRoute = await import("./route.ts");
const consentRoute = await import("../../me/ai-consent/route.ts");
const meRoute = await import("../../me/route.ts");
const proposalsRoute = await import("../../assistant/proposals/route.ts");

const test = setUpRouteTestDatabase({ today: "2027-01-10" });

const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xda, 0x00, 0x03, 0x01,
  0x11, 0xff, 0xd9,
]).toString("base64");

function readPhoto() {
  return photoRoute.POST(
    jsonRequest("POST", "/api/ingredients/nutrition-photo", {
      unit: "g",
      photo: { mediaType: "image/jpeg", base64: JPEG },
    }),
  );
}

function ask() {
  return proposalsRoute.POST(
    jsonRequest("POST", "/api/assistant/proposals", {
      text: "목요일 저녁 뭐야?",
      viewedWeek: "2027-01-11",
      selectedDay: null,
    }),
  );
}

async function aiConsentOfMe() {
  return (await (await meRoute.GET(apiRequest("GET", "/api/me"))).json()).me
    .aiConsent;
}

beforeEach(async () => {
  claude.parse.mockReset();
  claude.parse.mockResolvedValue({
    stop_reason: "end_turn",
    parsed_output: {
      isNutritionLabel: true,
      kcal: 350,
      carbG: 76,
      proteinG: 7,
      fatG: 2.5,
      basisText: "100 g",
      basisWeightAmount: 100,
      basisWeightUnit: "g",
      basisCountAmount: null,
      basisCountUnit: null,
    },
    usage: { input_tokens: 1, output_tokens: 1 },
  });
  askAssistant.mockReset();
  askAssistant.mockResolvedValue({
    stopReason: "end_turn",
    content: [],
    toolUses: [],
  });
  // AI 켜짐 + 옛 버전(2026-12-07)에만 동의한 사람
  await test.enableAi();
  await consentRoute.DELETE(apiRequest("DELETE", "/api/me/ai-consent"));
  await insertAiConsentRow(test.db, test.userId, "2026-12-07");
});

describe("B3-71 4번: 3단계 뒤 옛 버전에만 동의한 사람은 다음 AI 사용 전에 한 번 다시 동의한다", () => {
  it("/api/me: required true, version 2026-12-11, agreedVersion 2026-12-07 (앱은 '다시 동의' 판 2)", async () => {
    expect(await aiConsentOfMe()).toEqual({
      required: true,
      version: "2026-12-11",
      agreedVersion: "2026-12-07",
    });
  });

  it("대화·사진 모두 403 ai_consent_required이고 AI에 닿지 않는다", async () => {
    const talk = await ask();
    expect(talk.status).toBe(403);
    expect(await talk.json()).toEqual({
      ok: false,
      reason: "ai_consent_required",
    });
    const photo = await readPhoto();
    expect(photo.status).toBe(403);
    expect(await photo.json()).toEqual({
      ok: false,
      reason: "ai_consent_required",
    });
    expect(askAssistant).not.toHaveBeenCalled();
    expect(claude.parse).not.toHaveBeenCalled();
  });

  it("빌드 8(옛 문구 2026-12-07로 동의)은 400 invalid_input — 앱은 '앱을 업데이트해 주세요'(design-v3 33.1)", async () => {
    const response = await consentRoute.POST(
      jsonRequest("POST", "/api/me/ai-consent", { version: "2026-12-07" }),
    );
    expect(response.status).toBe(400);
  });

  it("새 문구로 한 번 다시 동의하면 대화·사진 모두 되고 더 묻지 않는다", async () => {
    const response = await consentRoute.POST(
      jsonRequest("POST", "/api/me/ai-consent", { version: "2026-12-11" }),
    );
    expect(response.status).toBe(200);
    expect(await aiConsentOfMe()).toEqual({
      required: false,
      version: "2026-12-11",
      agreedVersion: "2026-12-11",
    });
    expect((await ask()).status).toBe(200);
    expect((await readPhoto()).status).toBe(200);
  });
});
