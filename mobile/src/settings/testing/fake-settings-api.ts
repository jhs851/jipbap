/**
 * 설정 화면의 가짜 API (docs/api-v2.md 5.4): 설정·상시 재고 읽기, 하루 기준·탄수지방 참고값·평가 알림·싫어하는 재료·상시 재고 저장.
 * 검사는 서버와 같은 domain 함수다. testing/fake-server.ts의 installFakeServer가 부른다.
 */
import { parseCarbFatStandardInput } from "../../../../domain/carb-fat-standard.ts";
import { parseDislikedIngredientsInput } from "../../../../domain/disliked-ingredients.ts";
import { parseRatingRemindersInput } from "../../../../domain/rating-reminder.ts";
import { parseSettingsInput } from "../../../../domain/settings-input.ts";
import { buildStapleSettingsView } from "../../../../domain/staple-settings.ts";
import { json } from "../../testing/fake-response";
import type { FakeServer } from "../../testing/fake-server";

/** 읽기. 이 화면의 주소가 아니면 null */
export function readSettingsApi(server: FakeServer, url: URL): Response | null {
  if (url.pathname === "/api/settings") {
    if (server.failSettings) {
      return json(500, { ok: false, reason: "unexpected" });
    }
    return json(200, { ok: true, view: server.settings });
  }
  if (url.pathname === "/api/staples") {
    if (server.failStaples) {
      return json(500, { ok: false, reason: "unexpected" });
    }
    return json(200, {
      ok: true,
      view: buildStapleSettingsView(server.stapleRows),
    });
  }
  return null;
}

/** 쓰기. 이 화면의 주소가 아니면 undefined */
export function writeSettingsApi(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  if (method === "PUT" && path === "/api/settings") {
    const input: unknown = JSON.parse(String(body));
    server.savedSettingsBodies.push(input);
    // 검사는 서버와 같은 domain 함수 (L3 허용 범위)
    const parsed = parseSettingsInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = { ...server.settings, ...parsed.settings };
    return { ok: true, settings: parsed.settings };
  }
  if (method === "PUT" && path === "/api/settings/nutrition-extra") {
    const input: unknown = JSON.parse(String(body));
    server.savedCarbFatBodies.push(input);
    if (server.failCarbFatWrite) return { ok: false, reason: "unexpected" };
    const parsed = parseCarbFatStandardInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = { ...server.settings, ...parsed.standard };
    return { ok: true, ...parsed.standard };
  }
  if (method === "PUT" && path === "/api/settings/rating-reminders") {
    const input: unknown = JSON.parse(String(body));
    server.savedReminderBodies.push(input);
    if (server.failReminderWrite) return { ok: false, reason: "unexpected" };
    const parsed = parseRatingRemindersInput(input);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    server.settings = {
      ...server.settings,
      ratingReminders: parsed.ratingReminders,
    };
    return { ok: true, ratingReminders: parsed.ratingReminders };
  }
  if (method === "PUT" && path === "/api/settings/disliked-ingredients") {
    const input: unknown = JSON.parse(String(body));
    server.savedDislikedBodies.push(input);
    const parsed = parseDislikedIngredientsInput(input);
    if (!parsed.ok) return parsed;
    server.settings = { ...server.settings, dislikedIngredients: parsed.text };
    return { ok: true, dislikedIngredients: parsed.text };
  }
  // 새 재료 만들기 (api-v3 6.4): 분량 없음·상시 재고, 같은 이름(앞뒤 공백 뗌)은 name_taken
  if (method === "POST" && path === "/api/staples") {
    const input = JSON.parse(String(body)) as {
      name: string;
      category: string;
    };
    server.createdStapleBodies.push(input);
    const name = input.name.trim();
    const errors = [
      ...(name === ""
        ? [{ field: "name", code: "required" }]
        : [...name].length > 40
          ? [{ field: "name", code: "too_long" }]
          : []),
      ...(["protein", "carb", "veg_seasoning"].includes(input.category)
        ? []
        : [{ field: "category", code: "required" }]),
    ];
    if (errors.length > 0)
      return { ok: false, reason: "invalid_input", errors };
    if (server.stapleRows.some((row) => row.name === name)) {
      return { ok: false, reason: "name_taken" };
    }
    const id = Math.max(0, ...server.stapleRows.map((row) => row.id)) + 1;
    server.stapleRows = [
      ...server.stapleRows,
      { id, name, unit: null, isStaple: true, isFixedStaple: false },
    ];
    return {
      ok: true,
      ingredient: { id, name, removable: true, noAmount: true },
    };
  }
  const staple = /^\/api\/staples\/(\d+)$/.exec(path);
  if (method === "PUT" && staple !== null) {
    const id = Number(staple[1]);
    const { isStaple } = JSON.parse(String(body)) as { isStaple: boolean };
    const row = server.stapleRows.find((item) => item.id === id);
    if (row === undefined) return { ok: false, reason: "unknown_ingredient" };
    if (!isStaple && (row.isFixedStaple ?? row.unit === null)) {
      return { ok: false, reason: "not_removable" };
    }
    server.stapleRows = server.stapleRows.map((item) =>
      item === row ? { ...item, isStaple } : item,
    );
    return { ok: true, isStaple };
  }
  return undefined;
}
