import { describe, expect, it, vi } from "vitest";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import { jsonRequest } from "../../_shared/testing/route-request.ts";

// B3-20 POST /api/me/apple-authorization 주소 검사. 교환·저장은 data/apple-authorization.b3-20.test.ts가 본다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { POST } = await import("./route.ts");

setUpRouteTestDatabase({ today: "2026-12-02" });

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    jsonRequest("POST", "/api/me/apple-authorization", body, headers),
  );
}

describe("POST /api/me/apple-authorization", () => {
  it.each([
    ["code 없음", {}],
    ["글자가 아님", { code: 123 }],
    ["빈 글자", { code: "" }],
    ["2048자 넘음", { code: "x".repeat(2049) }],
  ])("%s → 400 invalid_input", async (_label, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("Apple로 이어지지 않은 계정(이메일)은 Apple을 부르지 않고 stored: false", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await post({ code: "c" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, stored: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("세션이 없으면 401", async () => {
    expect((await post({ code: "c" }, { cookie: "" })).status).toBe(401);
  });
});
