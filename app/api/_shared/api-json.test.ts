import { describe, expect, it } from "vitest";
import { API_LAYER_REJECTION_REASONS } from "../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer, unexpectedFailure } from "./api-json.ts";

// B2-01 공통 응답 규칙 (docs/api-v2.md 2.2·2.3·6장·8.3).

function expectCommonHeaders(response: Response) {
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
}

describe("apiJson: 성공과 data/의 규칙 거절", () => {
  it("성공은 200과 본문 그대로", async () => {
    const response = apiJson({ ok: true, missedDayCount: 0 });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, missedDayCount: 0 });
    expectCommonHeaders(response);
  });

  it("data/ 함수의 규칙 거절도 200이고 본문이 v1 결과와 글자까지 같다 (Q-API3 A)", async () => {
    const response = apiJson({ ok: false, reason: "confirmed_week" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      JSON.stringify({ ok: false, reason: "confirmed_week" }),
    );
    expectCommonHeaders(response);
  });
});

describe("rejectAtApiLayer: API 층의 거절 (B2-01 3번)", () => {
  it.each([
    ["invalid_input", 400],
    ["unsupported_media_type", 415],
    ["payload_too_large", 413],
    ["unknown_endpoint", 404],
    ["too_many_attempts", 429],
    ["unauthenticated", 401],
    ["application_incomplete", 403],
    ["pending_approval", 403],
    ["not_admin", 403],
    ["ai_disabled", 403],
    ["ai_consent_required", 403],
    ["ai_reconsent_required", 403],
    ["password_change_required", 403],
    ["no_password_login", 400],
    ["auto_cart_disabled", 403],
    ["body_consent_required", 403],
  ] as const)("%s는 %i과 { ok: false, reason }", async (reason, status) => {
    const response = rejectAtApiLayer(reason);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: false, reason });
    expectCommonHeaders(response);
  });

  it("사유 목록(domain/api-responses.ts)과 위 표가 같다", () => {
    expect([...API_LAYER_REJECTION_REASONS].sort()).toEqual(
      [
        "invalid_input",
        "payload_too_large",
        "unknown_endpoint",
        "unsupported_media_type",
        "too_many_attempts",
        "unauthenticated",
        "application_incomplete",
        "pending_approval",
        "not_admin",
        "ai_disabled",
        "ai_consent_required",
        "ai_reconsent_required",
        "password_change_required",
        "no_password_login",
        "auto_cart_disabled",
        "body_consent_required",
      ].sort(),
    );
  });
});

describe("unexpectedFailure: 예상 못 한 오류", () => {
  it("500과 { ok: false, reason: 'unexpected' }", async () => {
    const response = unexpectedFailure();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
    expectCommonHeaders(response);
  });
});
