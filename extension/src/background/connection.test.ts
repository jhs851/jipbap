import { beforeEach, describe, expect, it } from "vitest";
import { browser } from "wxt/browser";
import { fakeBrowser } from "wxt/testing/fake-browser";
import {
  closeConnectionNotice,
  connect,
  disconnect,
  endConnection,
  readConnection,
} from "./connection.ts";
import { fakeApi, json } from "./testing/fake-api.ts";
import { clearToken, readToken, saveToken } from "./token-store.ts";

// 앱과의 연결 (design-v3 35.3~35.5, F3-10)

beforeEach(() => fakeBrowser.reset());

const TOKEN = { token: "t".repeat(43), expiresAt: "2027-03-01T00:00:00.000Z" };

function withAuth(deps: ReturnType<typeof fakeApi>["deps"]) {
  return { ...deps, auth: { readToken, signedOut: clearToken } };
}

async function rememberAccountData() {
  await browser.storage.session.set({
    "view:default": { kind: "ready" },
    "week:2026-12-07": { kind: "ready" },
    notice: { notice: { kind: "product_saved", itemName: "목살" } },
    panelUi: { expanded: true, weekStart: null, scrollTop: 0 },
    cartRun: { state: "running" },
  });
  await browser.storage.local.set({
    opened: { date: "2026-12-06", weeks: { "2026-12-07": [1] } },
    cartMarks: { date: "2026-12-06", weeks: {} },
  });
}

describe("연결 상태", () => {
  it("토큰이 있으면 연결됨, 알림 없음", async () => {
    expect(await readConnection()).toEqual({ connected: false, notice: null });
    await saveToken(TOKEN);
    expect(await readConnection()).toEqual({ connected: true, notice: null });
  });

  it("연결하면 끝남·끊음 알림이 사라진다", async () => {
    await endConnection();
    const { deps } = fakeApi({
      "/api/extension/token": json({ ok: true, ...TOKEN }),
    });
    expect(await connect(withAuth(deps), "12345678")).toEqual({
      kind: "paired",
    });
    expect(await readConnection()).toEqual({ connected: true, notice: null });
  });
});

describe("연결이 끝남 (35.4)", () => {
  it("토큰·기억한 목록·결과 알림·열어봄·담음을 지우고 끝남 알림. 펼침과 모두 담기 한 번은 둔다", async () => {
    await saveToken(TOKEN);
    await rememberAccountData();
    await endConnection();

    expect(await readConnection()).toEqual({
      connected: false,
      notice: "ended",
    });
    const session = await browser.storage.session.get(null);
    expect(Object.keys(session).sort()).toEqual([
      "cartRun",
      "connectionNotice",
      "panelUi",
    ]);
    expect(await browser.storage.local.get(["opened", "cartMarks"])).toEqual(
      {},
    );
  });

  it("알림을 닫으면 사라진다", async () => {
    await endConnection();
    await closeConnectionNotice();
    expect(await readConnection()).toEqual({ connected: false, notice: null });
  });
});

describe("이 PC에서 연결 끊기 (35.5)", () => {
  it("서버가 받으면 끊었습니다 알림, 기억한 것을 지운다", async () => {
    await saveToken(TOKEN);
    await rememberAccountData();
    const { deps, calls } = fakeApi({
      "/api/extension/token": json({ ok: true }),
    });
    expect(await disconnect(withAuth(deps))).toEqual({
      connected: false,
      notice: "unpaired",
    });
    expect(calls[0]?.headers.Authorization).toBe(`Bearer ${TOKEN.token}`);
    expect(await browser.storage.local.get("opened")).toEqual({});
  });

  it("이미 끝남(401)이어도 끊었습니다 (끝남 알림을 따로 남기지 않는다)", async () => {
    await saveToken(TOKEN);
    const { deps } = fakeApi({
      "/api/extension/token": json(
        { ok: false, reason: "unauthenticated" },
        401,
      ),
    });
    expect(await disconnect(withAuth(deps))).toEqual({
      connected: false,
      notice: "unpaired",
    });
  });

  it.each([
    ["서버에 닿지 못함", "network-error" as const],
    ["500", json({ ok: false, reason: "unexpected" }, 500)],
  ])("%s → 이 PC에서는 지우고 서버에 알리지 못함", async (_, reply) => {
    await saveToken(TOKEN);
    const { deps } = fakeApi({ "/api/extension/token": reply });
    expect(await disconnect(withAuth(deps))).toEqual({
      connected: false,
      notice: "unpaired-unreported",
    });
    expect(await readToken()).toBeNull();
  });
});
