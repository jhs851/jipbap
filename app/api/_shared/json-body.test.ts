import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES, readJsonObjectBody } from "./json-body.ts";

// B2-01 3번: 받는 값이 틀린 모양이면 서버 오류가 아니라 API 문서(v2)의 거절 사유 코드가 온다.
// 쓰기 본문의 공통 검사 (docs/api-v2.md 2.3·8.3). 응답 상태는 api-json.test.ts가 본다.

function post(body: BodyInit | null, headers: Record<string, string>): Request {
  return new Request("http://localhost/api/anything", {
    method: "POST",
    body,
    headers,
  });
}

const JSON_TYPE = { "content-type": "application/json" };

describe("readJsonObjectBody: 받는 것", () => {
  it("JSON 객체를 그대로 돌려준다", async () => {
    expect(await readJsonObjectBody(post('{"recipeId":9}', JSON_TYPE))).toEqual(
      { ok: true, body: { recipeId: 9 } },
    );
  });

  it("빈 객체 {}를 받는다 (본문이 없는 동작은 {}를 보낸다)", async () => {
    expect(await readJsonObjectBody(post("{}", JSON_TYPE))).toEqual({
      ok: true,
      body: {},
    });
  });

  it.each([
    "application/json; charset=utf-8",
    "Application/JSON",
    " application/json ",
  ])("Content-Type %s도 JSON으로 받는다", async (contentType) => {
    const result = await readJsonObjectBody(
      post("{}", { "content-type": contentType }),
    );
    expect(result.ok).toBe(true);
  });

  it("16 KB 딱 맞는 본문은 받는다", async () => {
    const filler = "a".repeat(MAX_BODY_BYTES - '{"x":""}'.length);
    const result = await readJsonObjectBody(
      post(`{"x":"${filler}"}`, JSON_TYPE),
    );
    expect(result.ok).toBe(true);
  });
});

describe("readJsonObjectBody: 거절", () => {
  it.each([
    ["없음", {}],
    ["text/plain", { "content-type": "text/plain" }],
    ["폼 전송", { "content-type": "application/x-www-form-urlencoded" }],
    ["multipart", { "content-type": "multipart/form-data; boundary=x" }],
    ["비슷한 이름", { "content-type": "application/jsonp" }],
  ])(
    "Content-Type이 %s이면 unsupported_media_type (다른 사이트의 폼 전송 막기)",
    async (_label, headers) => {
      expect(await readJsonObjectBody(post("{}", headers))).toEqual({
        ok: false,
        reason: "unsupported_media_type",
      });
    },
  );

  it("16 KB를 넘으면 payload_too_large", async () => {
    const filler = "a".repeat(MAX_BODY_BYTES);
    expect(
      await readJsonObjectBody(post(`{"x":"${filler}"}`, JSON_TYPE)),
    ).toEqual({ ok: false, reason: "payload_too_large" });
  });

  it("Content-Length가 16 KB를 넘는다고 밝히면 읽기 전에 payload_too_large", async () => {
    const request = post("{}", {
      ...JSON_TYPE,
      "content-length": String(MAX_BODY_BYTES + 1),
    });
    expect(await readJsonObjectBody(request)).toEqual({
      ok: false,
      reason: "payload_too_large",
    });
  });

  it.each([
    ["빈 본문", ""],
    ["JSON이 아님", "abc"],
    ["잘린 JSON", '{"recipeId":'],
    ["배열", "[1,2]"],
    ["null", "null"],
    ["숫자", "9"],
    ["글자", '"2026-12-07"'],
  ])("본문이 %s이면 invalid_input", async (_label, body) => {
    expect(await readJsonObjectBody(post(body, JSON_TYPE))).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("UTF-8로 읽히지 않는 바이트면 invalid_input", async () => {
    const bytes = new Uint8Array([0x7b, 0xff, 0x7d]); // "{", 잘못된 바이트, "}"
    expect(await readJsonObjectBody(post(bytes, JSON_TYPE))).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });
});
