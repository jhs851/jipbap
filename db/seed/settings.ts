/**
 * 설정 기본값 (B-05 1번). SPEC 2장의 하루 기준(1,800 kcal / 165 g)과 일요일 점심 치팅이다.
 * 기준 숫자를 적어 두는 곳은 여기(시드)와 테스트 픽스처뿐이다. 생성·판정 로직은 설정을 입력으로 받는다 (B-05 5번).
 */
import type { Settings } from "../../domain/settings.ts";

export const SEED_SETTINGS: Settings = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
};

/**
 * 심바의 싫어하는 재료 문장 (v2 D1, B2-12 1번). SPEC 3장의 "싫어하는 재료:" 줄에서 취향 부분만 글자 그대로 옮겼다.
 * v3부터는 새 사용자의 기본값이 아니다. 승인 때 복사(seedUserDefaults)는 빈 칸으로 넣고(NEW_USER_DISLIKED_INGREDIENTS),
 * 이 문장은 심바 계정을 흉내 내는 준비물(E2E 고정 계정, 테스트 계정)과 마이그레이션 0002만 쓴다.
 * 같은 줄의 앱 동작 설명("풀에 새 레시피를 추가할 때 이 조건을 지킨다", "앱이 막지는 않고, ...")은 넣지 않는다 (2026-11-29 심바 결정).
 * 이미 시드가 들어간 DB에는 마이그레이션 0002_disliked_ingredients.sql이 같은 문장을 넣는다 (db/disliked-ingredients-migration.test.ts가 둘이 같은지 본다).
 */
export const SEED_DISLIKED_INGREDIENTS =
  "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)";

/** 하루 탄수화물·지방 기준의 기본값 (v2 A4, B2-10 3번, v2 Q40). SPEC 2장의 참고값 150 g / 50 g. DB 칸의 기본값과 같다. */
export const SEED_CARB_FAT_STANDARD = {
  dailyCarbG: 150,
  dailyFatG: 50,
} as const;
