import { describe, expect, it, vi } from "vitest";
import {
  getSettingsView,
  saveCarbFatStandard,
  saveDislikedIngredients,
  saveSettings,
} from "../../../../data/settings.ts";
import { setUpRouteTestDatabase } from "../../../../data/testing/route-test-database.ts";
import type {
  SaveRatingRemindersResponse,
  SettingsSuccess,
} from "../../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-35 평가 요청 알림 시각 저장 (v2 Q39 B, 2026-11-30 리더십 결정 A: 서버 저장, 30분 단위, 점심 11:00 ~ 16:00, 저녁 18:00 ~ 23:30).
// 실제 route.ts의 PUT과 GET /api/settings를 부른다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET } = await import("../route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

async function readReminders() {
  const response = await GET(apiRequest("GET", "/api/settings"));
  expect(response.status).toBe(200);
  const body: SettingsSuccess = await response.json();
  return body.view.ratingReminders;
}

async function save(
  body: unknown,
): Promise<{ status: number; body: SaveRatingRemindersResponse }> {
  const response = await PUT(
    jsonRequest("PUT", "/api/settings/rating-reminders", body),
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  return { status: response.status, body: await response.json() };
}

const reminders = (lunch: [boolean, unknown], dinner: [boolean, unknown]) => ({
  lunch: { enabled: lunch[0], time: lunch[1] },
  dinner: { enabled: dinner[0], time: dinner[1] },
});

describe("B2-35 1번: 처음 값", () => {
  it("설정을 읽으면 점심 켜짐·14:00, 저녁 켜짐·21:00이 온다", async () => {
    expect(await readReminders()).toEqual({
      lunch: { enabled: true, time: "14:00" },
      dinner: { enabled: true, time: "21:00" },
    });
  });
});

describe("B2-35 2번: 저장하고 읽기, 끄고 다시 켜기", () => {
  it("점심 13:00, 저녁 끔을 저장하면 그대로 온다. 저녁을 다시 켜면 끄기 전 시각(21:00)이다", async () => {
    const saved = await save(reminders([true, "13:00"], [false, "21:00"]));
    expect(saved).toEqual({
      status: 200,
      body: {
        ok: true,
        ratingReminders: {
          lunch: { enabled: true, time: "13:00" },
          dinner: { enabled: false, time: "21:00" },
        },
      },
    });
    expect(await readReminders()).toEqual({
      lunch: { enabled: true, time: "13:00" },
      dinner: { enabled: false, time: "21:00" },
    });

    // 앱은 끈 동안에도 시각을 보낸다(PUT, 바뀐 뒤 값 전체). 켜기만 바꿔 보내면 시각은 그대로다
    expect(
      (await save(reminders([true, "13:00"], [true, "21:00"]))).body.ok,
    ).toBe(true);
    expect((await readReminders()).dinner).toEqual({
      enabled: true,
      time: "21:00",
    });
  });

  it("같은 값을 두 번 보내도 같다", async () => {
    const body = reminders([true, "12:30"], [true, "20:00"]);
    expect((await save(body)).body).toEqual((await save(body)).body);
    expect(await readReminders()).toEqual(body);
  });
});

describe("B2-35 3번 (경계): 범위의 양 끝은 저장되고 바깥과 틀린 모양은 거절된다", () => {
  it("점심 11:00·16:00, 저녁 18:00·23:30은 저장된다", async () => {
    for (const body of [
      reminders([true, "11:00"], [true, "18:00"]),
      reminders([true, "16:00"], [true, "23:30"]),
    ]) {
      expect((await save(body)).body.ok).toBe(true);
      expect(await readReminders()).toEqual(body);
    }
  });

  it.each([
    ["24:00", "invalid_time"],
    ["13:60", "invalid_time"],
    ["-1:00", "invalid_time"],
    ["", "required"],
    [1300, "invalid_time"],
    ["13:15", "not_on_step"],
    ["10:30", "out_of_range"],
    ["16:30", "out_of_range"],
    ["00:00", "out_of_range"],
  ])("점심 %s → %s이고 저장되지 않는다", async (time, code) => {
    const before = await readReminders();
    expect(await save(reminders([true, time], [true, "21:00"]))).toEqual({
      status: 200,
      body: {
        ok: false,
        reason: "invalid_input",
        errors: [{ field: "lunch.time", code }],
      },
    });
    expect(await readReminders()).toEqual(before);
  });

  it("두 끼니가 함께 틀리면(점심 16:30, 저녁 23:59) 오류가 함께 온다. 저녁 17:30은 out_of_range다", async () => {
    expect(
      (await save(reminders([true, "16:30"], [true, "23:59"]))).body,
    ).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "lunch.time", code: "out_of_range" },
        { field: "dinner.time", code: "not_on_step" },
      ],
    });
    expect(
      (await save(reminders([true, "14:00"], [true, "17:30"]))).body,
    ).toMatchObject({
      errors: [{ field: "dinner.time", code: "out_of_range" }],
    });
  });

  it("4번: 점심이 저녁보다 늦을 수 없다 (점심 상한 16:00 < 저녁 하한 18:00). 점심 22:00은 범위 밖으로 거절된다", async () => {
    expect(
      (await save(reminders([true, "22:00"], [true, "21:00"]))).body,
    ).toMatchObject({
      errors: [{ field: "lunch.time", code: "out_of_range" }],
    });
  });

  it("본문 모양: Content-Type이 JSON이 아니면 415, 배열이면 400", async () => {
    const plain = await PUT(
      new Request("http://localhost/api/settings/rating-reminders", {
        method: "PUT",
        headers: withTestSession({ "Content-Type": "text/plain" }),
        body: "{}",
      }),
    );
    expect(plain.status).toBe(415);
    expect((await save([1])).status).toBe(400);
  });
});

describe("B2-35 5번: 다른 설정 저장과 서로 지우지 않는다", () => {
  it("웹 설정(칼로리) 저장, 싫어하는 재료 저장, 탄수·지방 기준 저장 뒤에도 알림 값이 남고, 알림 저장도 그 값들을 지우지 않는다", async () => {
    const saved = reminders([false, "12:00"], [true, "22:30"]);
    await save(saved);

    expect(
      (
        await saveSettings(
          test.userId,
          {
            dailyKcal: 2000,
            dailyProteinG: 170,
            cheatWeekday: "sat",
            cheatSlot: "dinner",
          },
          test.db,
        )
      ).ok,
    ).toBe(true);
    expect(
      (await saveDislikedIngredients(test.userId, { text: "오이" }, test.db))
        .ok,
    ).toBe(true);
    expect(
      (
        await saveCarbFatStandard(
          test.userId,
          { dailyCarbG: 200, dailyFatG: 60 },
          test.db,
        )
      ).ok,
    ).toBe(true);
    expect(await readReminders()).toEqual(saved);

    await save(reminders([true, "13:00"], [true, "21:00"]));
    expect(await getSettingsView(test.userId, test.db)).toMatchObject({
      dailyKcal: 2000,
      dailyProteinG: 170,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
      dislikedIngredients: "오이",
      dailyCarbG: 200,
      dailyFatG: 60,
    });
  });
});
