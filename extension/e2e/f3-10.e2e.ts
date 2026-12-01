import { mkdirSync } from "node:fs";
import type { BrowserContext, Locator, Page, Route } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../../db/e2e/prepare.ts";
import { connectExtension, extensionWorker } from "./connect-extension.ts";
import { API_BASE_URL, expect, test } from "./extension-test.ts";
import { handle, openPanel, panel, week } from "./locators.ts";

/**
 * F3-10 확장 로그인 (design-v3 35.3~35.5)과 35.7 캡처 1~4번.
 *
 * 연결 주소(`/api/extension/token`, B3-18)는 계정 브랜치에만 있다. 그래서 서비스 워커의 그 요청은 `context.route`로 흉내 낸다
 * (확장이 서버에 보내는 모양과 받는 답의 모양은 api-v3 3.2 그대로). 장보기 목록은 진짜 E2E 서버를 읽는다.
 * 연결이 끝나는 것(401)은 장보기 목록 주소 한 번을 401로 돌려줘 만든다.
 * 캡처는 F3_10_CAPTURE_DIR(없으면 test-results/f3-10-captures)에 남긴다.
 */

const CAPTURE_DIR =
  process.env.F3_10_CAPTURE_DIR ?? "test-results/f3-10-captures";
const TOKEN_URL = `${API_BASE_URL}/api/extension/token`;
const SHOPPING_LIST_URL = `${API_BASE_URL}/api/weeks/*/shopping-list`;

type TokenReply =
  | "paired"
  | "invalid"
  | "too-many"
  | "network"
  | "unpaired"
  | "unpair-network";

test.describe.configure({ timeout: 90_000 });

test.beforeAll(() => {
  mkdirSync(CAPTURE_DIR, { recursive: true });
});

test.beforeEach(async () => {
  await resetE2eDatabase();
  await insertE2eWeekPlan(week("2026-12-07", "confirmed"));
});

async function capture(target: Page | Locator, name: string) {
  // 펼치고 접는 움직임(200ms)이 끝난 모습으로 찍는다
  await target.screenshot({
    path: `${CAPTURE_DIR}/${name}.png`,
    animations: "disabled",
  });
}

/**
 * 작은 창은 Chrome이 내용 크기로 창을 정한다 (popup.css에 높이 없음). 그래서 화면 전체가 아니라 내용(`main.popup`, 폭 320)만 찍는다.
 * (화면 높이를 줄여 찍으면 headless Chromium이 이전 크기의 그림을 섞어 내서 쓰지 않는다)
 */
async function capturePopup(popup: Page, name: string) {
  await capture(popup.locator("main.popup"), name);
}

/** 연결 주소 흉내. 받은 요청을 남긴다 */
async function fakeTokenApi(
  context: BrowserContext,
  reply: { next: TokenReply },
) {
  const received: {
    method: string;
    body: string | null;
    auth: string | null;
  }[] = [];
  await context.route(TOKEN_URL, async (route: Route) => {
    const request = route.request();
    received.push({
      method: request.method(),
      body: request.postData(),
      auth: request.headers().authorization ?? null,
    });
    const json = (status: number, body: unknown, headers = {}) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers,
        body: JSON.stringify(body),
      });
    switch (reply.next) {
      case "paired":
        return json(200, {
          ok: true,
          token: "e2e-paired-token-0123456789abcdefghijklmnop",
          expiresAt: "2027-03-01T00:00:00.000Z",
        });
      case "invalid":
        return json(400, { ok: false, reason: "pairing_code_invalid" });
      case "too-many":
        return json(
          429,
          { ok: false, reason: "too_many_attempts" },
          { "Retry-After": "125" },
        );
      case "network":
      case "unpair-network":
        return route.abort("internetdisconnected");
      case "unpaired":
        return json(200, { ok: true });
    }
  });
  return received;
}

async function popupPage(context: BrowserContext): Promise<Page> {
  const worker = await extensionWorker(context);
  const extensionId = new URL(worker.url()).host;
  const popup = await context.newPage();
  // 작은 창 폭 320 (design-v2 20.9). 찍을 때는 내용만 찍는다 (capturePopup)
  await popup.setViewportSize({ width: 320, height: 420 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  return popup;
}

function codeInput(scope: Page | Locator) {
  return scope.getByRole("textbox", { name: "연결 코드 8자리" });
}

function connectButton(scope: Page | Locator) {
  return scope.getByRole("button", { name: /^연결/ });
}

test("35.3 작은 창: 연결 안 됨이면 어느 탭에서든 연결 칸. 숫자 8개가 돼야 연결, 실패 글, 성공하면 연결했습니다 (캡처 1)", async ({
  context,
}) => {
  const reply = { next: "invalid" as TokenReply };
  const received = await fakeTokenApi(context, reply);
  const popup = await popupPage(context);

  await expect(
    popup.getByRole("heading", { name: "앱과 연결해 주세요" }),
  ).toBeVisible();
  // 처음 열리면 코드 칸에 초점
  await expect(codeInput(popup)).toBeFocused();
  await expect(connectButton(popup)).toBeDisabled();
  await capturePopup(popup, "1-popup-empty");

  // 숫자만, 네 자리마다 띄움, 8개를 넘으면 앞 8개
  await codeInput(popup).fill(" 4821-0937 55");
  await expect(codeInput(popup)).toHaveValue("4821 0937");
  await expect(connectButton(popup)).toBeEnabled();

  // 틀린 코드: 칸 아래 실패 글, 칸의 글자를 모두 골라 둔다
  await codeInput(popup).press("Enter");
  const error = popup.getByRole("alert");
  await expect(error).toHaveText(
    "코드가 맞지 않거나 끝났습니다. 앱에서 새 코드를 받아 넣어 주세요.",
  );
  expect(received.at(-1)).toMatchObject({
    method: "POST",
    body: JSON.stringify({ code: "48210937" }),
  });
  await expect(codeInput(popup)).toBeFocused();
  expect(
    await codeInput(popup).evaluate(
      (input: HTMLInputElement) =>
        input.selectionEnd !== null &&
        input.selectionEnd - (input.selectionStart ?? 0) === input.value.length,
    ),
  ).toBe(true);
  await capturePopup(popup, "1-popup-error-invalid");

  reply.next = "too-many";
  await connectButton(popup).click();
  await expect(error).toHaveText(
    "시도가 너무 많습니다. 3분 뒤 다시 해 주세요.",
  );

  reply.next = "network";
  await connectButton(popup).click();
  await expect(error).toHaveText(
    "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
  );
  await capturePopup(popup, "1-popup-error-network");

  reply.next = "paired";
  await connectButton(popup).click();
  await expect(
    popup.getByRole("heading", { name: /연결했습니다$/ }),
  ).toBeVisible();
  await expect(
    popup.getByText("쿠팡을 열면 오른쪽에 장보기 목록이 보입니다."),
  ).toBeVisible();
  await expect(popup.getByRole("button", { name: "쿠팡 열기" })).toBeVisible();
  await capturePopup(popup, "1-popup-paired");

  // 다시 열면 연결된 작은 창: 맨 아래 "앱과 연결됨 · 연결 끊기"
  await popup.reload();
  await expect(
    popup.getByRole("heading", { name: "쿠팡에서 보입니다" }),
  ).toBeVisible();
  await expect(popup.getByText("앱과 연결됨")).toBeVisible();
  await capturePopup(popup, "1-popup-connected");
});

test("35.3·35.4 판: 손잡이 '연결', 판을 펴면 연결 칸. 연결하면 목록과 '앱과 연결했습니다.', 다른 탭도 바로 연결 모양 (캡처 2)", async ({
  context,
}) => {
  const reply = { next: "paired" as TokenReply };
  await fakeTokenApi(context, reply);
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/");
  const other = await context.newPage();
  await other.setViewportSize({ width: 1600, height: 900 });
  await other.goto("https://www.coupang.com/np/search?q=x");
  await page.bringToFront();

  await expect(handle(page)).toHaveAccessibleName(
    "장보기 목록 펼치기, 앱과 연결 필요",
  );
  await expect(handle(page)).toContainText("연결");
  await capture(page, "2-handle-connect");

  await handle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(
    panel(page).getByRole("heading", { name: "앱과 연결해 주세요" }),
  ).toBeVisible();
  await expect(codeInput(panel(page))).toBeFocused();
  // 주 줄·모두 담기·목록이 없다
  await expect(
    panel(page).getByRole("button", { name: "이전 주" }),
  ).toHaveCount(0);
  await expect(
    panel(page).getByText("연결은 이 PC의 Chrome에만 남습니다."),
  ).toBeVisible();
  await capture(page, "2-panel-connect-empty");

  await codeInput(panel(page)).fill("48210937");
  await codeInput(panel(page)).press("Enter");
  await expect(panel(page).getByText("앱과 연결했습니다.")).toBeVisible();
  await expect(
    panel(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  await expect(panel(page).locator("li.item").first()).toBeVisible();
  await capture(page, "2-panel-paired");

  // 다른 쿠팡 탭의 손잡이도 바로 연결된 모양 (확장 저장소의 바뀜)
  await expect(handle(other)).toHaveAccessibleName(
    /^장보기 목록 펼치기, 살 것 \d+$/,
  );
});

test("35.4 연결 끝남: 목록 읽기가 401이면 토큰과 기억한 목록을 지우고 연결 칸 위에 알림. 접혀 있으면 말풍선 (캡처 3)", async ({
  context,
}) => {
  await connectExtension(context);
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await expect(panel(page).locator("li.item").first()).toBeVisible();

  await context.route(SHOPPING_LIST_URL, (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, reason: "unauthenticated" }),
    }),
  );
  // 탭이 다시 보이면 다시 읽는다 (20.8)
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    panel(page).getByText(/^연결이 끝났습니다\. 확장에서 연결을 끊었거나/),
  ).toBeVisible();
  await expect(
    panel(page).getByRole("heading", { name: "앱과 연결해 주세요" }),
  ).toBeVisible();
  await expect(panel(page).locator("li.item")).toHaveCount(0);
  await capture(page, "3-panel-ended");

  const worker = await extensionWorker(context);
  const stored = await worker.evaluate(async () => ({
    local: await chrome.storage.local.get(null),
    session: Object.keys(await chrome.storage.session.get(null)),
  }));
  expect(stored.local["extension-token"]).toBeUndefined();
  expect(stored.local.opened).toBeUndefined();
  expect(stored.session.filter((key) => key.startsWith("view:"))).toEqual([]);

  // 접으면 손잡이 옆 말풍선
  await panel(page).getByRole("button", { name: "목록 접기" }).click();
  await expect(
    page.getByText(
      "연결이 끝났습니다. 앱에서 새 코드를 받아 다시 연결해 주세요.",
    ),
  ).toBeVisible();
  await capture(page, "3-handle-ended-bubble");
});

test("35.5 판 맨 아래 '이 PC에서 연결 끊기'와 확인 줄, 끊으면 연결 칸 위 완료 알림. 서버에 닿지 못하면 warn (캡처 4)", async ({
  context,
}) => {
  await connectExtension(context);
  const reply = { next: "unpaired" as TokenReply };
  const received = await fakeTokenApi(context, reply);
  const page = await context.newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("https://www.coupang.com/");
  await openPanel(page);
  await expect(panel(page).locator("li.item").first()).toBeVisible();

  // 고정 영역과 스크롤 영역의 경계 (design-v2 20.3): 맨 위에서는 선이 없고, 스크롤하면 고정 영역 아래 끝에 1px line
  const scrollArea = panel(page).locator(".scroll");
  const edgeLine = () =>
    scrollArea.evaluate((el) => getComputedStyle(el, "::before").content);
  await expect(scrollArea).not.toHaveClass(/scroll-scrolled/);
  expect(await edgeLine()).toBe("none");
  // 맨 위에서는 마지막 덩어리 → 안내 줄 12 (고정 영역 아래 8 + 안내 줄 위 4, 20.3)
  const topGap = await panel(page).evaluate((el) => {
    const fixed = el.querySelector(".cart-area")?.getBoundingClientRect();
    const guide = el.querySelector(".guide")?.getBoundingClientRect();
    return fixed && guide ? guide.top - fixed.bottom : null;
  });
  expect(topGap).toBe(12);
  const unpair = panel(page).getByRole("button", {
    name: "이 PC에서 연결 끊기",
  });
  await unpair.scrollIntoViewIfNeeded();
  await expect(scrollArea).toHaveClass(/scroll-scrolled/);
  expect(await edgeLine()).toBe('""');
  const fixedBottom = await panel(page)
    .locator(".cart-area")
    .evaluate((el) => el.getBoundingClientRect().bottom);
  const lineTop = await scrollArea.evaluate(
    (el) => el.getBoundingClientRect().top,
  );
  // 고정 영역 아래 안쪽 여백 8 뒤에 선 (20.3)
  expect(lineTop).toBe(fixedBottom + 8);
  await capture(page, "4-panel-unpair-button");
  await unpair.click();
  await expect(
    panel(page).getByText(
      "이 PC에서 연결을 끊을까요? 다시 쓰려면 앱에서 새 코드를 받아야 합니다.",
    ),
  ).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "취소" })).toBeFocused();
  await capture(page, "4-panel-unpair-confirm");

  await panel(page).getByRole("button", { name: "끊기" }).click();
  await expect(
    panel(page).getByText("이 PC에서 연결을 끊었습니다."),
  ).toBeVisible();
  await expect(
    panel(page).getByRole("heading", { name: "앱과 연결해 주세요" }),
  ).toBeVisible();
  expect(received.at(-1)?.method).toBe("DELETE");
  expect(received.at(-1)?.auth).toMatch(/^Bearer /);
  await capture(page, "4-panel-unpaired");

  // 다시 연결하고, 이번에는 서버에 닿지 못한 채 끊는다
  await connectExtension(context);
  await expect(panel(page).locator("li.item").first()).toBeVisible();
  reply.next = "unpair-network";
  await panel(page)
    .getByRole("button", { name: "이 PC에서 연결 끊기" })
    .click();
  await panel(page).getByRole("button", { name: "끊기" }).click();
  await expect(
    panel(page).getByText(
      "이 PC에서는 연결을 지웠지만 서버에 알리지 못했습니다. 그 연결은 90일 동안 쓰지 않으면 끝납니다.",
    ),
  ).toBeVisible();
  await capture(page, "4-panel-unpaired-unreported");
});

test("35.5 작은 창의 연결 끊기", async ({ context }) => {
  await connectExtension(context);
  await fakeTokenApi(context, { next: "unpaired" });
  const popup = await popupPage(context);
  await popup.getByRole("button", { name: "연결 끊기" }).click();
  await expect(popup.getByRole("button", { name: "취소" })).toBeFocused();
  await capturePopup(popup, "4-popup-unpair-confirm");
  await popup.getByRole("button", { name: "끊기" }).click();
  await expect(popup.getByText("이 PC에서 연결을 끊었습니다.")).toBeVisible();
  await expect(codeInput(popup)).toBeVisible();
  await capturePopup(popup, "4-popup-unpaired");
});
