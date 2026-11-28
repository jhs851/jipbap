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
