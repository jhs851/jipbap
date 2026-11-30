import type { Page } from "@playwright/test";
import type { insertE2eWeekPlan } from "../../db/e2e/prepare.ts";
import { expect } from "./extension-test.ts";

/** 확장 E2E가 함께 쓰는 찾기와 시작 상태 */

export type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// e2e/f06-shopping-list.e2e.ts의 2026-11-30 주와 같은 식단 (목살 510 g → 검색어 "돼지 목살 구이용 500g", 두부 2모, 계란 10구 1판).
const DAYS: WeekSpec["days"] = {
  mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "차돌박이 숙주볶음 + 밥"],
  thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
  fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "skip"],
  sat: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "eat_out"],
};

export function week(weekStart: string, status: WeekSpec["status"]): WeekSpec {
  return { weekStart, status, days: DAYS };
}

export function handle(page: Page) {
  return page.getByRole("button", { name: /^장보기 목록 펼치기/ });
}

export function panel(page: Page) {
  return page.getByRole("complementary", { name: "집밥 장보기 목록" });
}

/** 목록을 펼친다. 쿠팡 안에서 화면을 옮겨 이미 펼쳐져 있으면(기억한 상태, 20.2) 그대로 둔다 */
export async function openPanel(page: Page) {
  await expect(handle(page).or(panel(page))).toBeVisible();
  if (!(await panel(page).isVisible())) await handle(page).click();
  await expect(panel(page)).toBeVisible();
}
