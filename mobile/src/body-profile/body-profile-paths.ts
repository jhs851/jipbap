import type { Href } from "expo-router";
import { BODY_PROFILE_PATH } from "./body-consent-paths";

/**
 * 몸 정보 입력 화면·추천 기준 화면의 주소 (design-v3 48.1 이동 표). 둘 다 밀어 들어가는 화면이다.
 * - settings: 설정 탭 Stack (몸 정보 화면 위). onboarding: 로그인 묶음 Stack (온보딩 위, 탭 바 없음)
 * - 입력 화면의 `focus`: 추천 화면에서 **목표 새로 정하기**(goal)·**기초대사량 고치기**(bmr)로 왔을 때 그 칸으로 스크롤
 * - 추천 화면의 `from`: input(입력 화면에서 저장 뒤) · recalc(몸 정보 화면의 다시 계산, 49장)
 */
export type BodyPlace = "settings" | "onboarding";
export type InputFocus = "goal" | "bmr";

const INPUT_PATH: Record<BodyPlace, string> = {
  settings: "/settings/body-input",
  // 로그인 묶음의 화면 이름은 온보딩 뒤에 오게 onboarding-으로 시작한다: 상태가 온보딩으로 바뀌면
  // 묶음이 허락된 화면 가운데 첫 화면을 여는데, body-input이 onboarding보다 앞에 놓였다 (jest에서 확인)
  onboarding: "/onboarding-body-input",
};

const RECOMMENDATION_PATH: Record<BodyPlace, string> = {
  settings: "/settings/body-recommendation",
  onboarding: "/onboarding-body-recommendation",
};

export function bodyInputHref(place: BodyPlace, focus?: InputFocus): Href {
  const path = INPUT_PATH[place];
  return (focus === undefined ? path : `${path}?focus=${focus}`) as Href;
}

export function recommendationHref(
  place: BodyPlace,
  from: "input" | "recalc",
): Href {
  return `${RECOMMENDATION_PATH[place]}?from=${from}` as Href;
}

/** 추천을 저장했거나 저장하지 않았을 때 한 번에 돌아갈 곳 (48.1): 스택에 몸 정보 화면이 있으면 그 화면, 온보딩이면 온보딩 */
export function returnHref(place: BodyPlace): Href {
  return place === "settings" ? BODY_PROFILE_PATH : ("/onboarding" as Href);
}

/** **기준 직접 넣기**로 돌아갈 곳: 온보딩이면 온보딩, 설정 쪽이면 설정 첫 화면 (48.1) */
export function standardInputHref(place: BodyPlace): Href {
  return place === "settings" ? ("/settings" as Href) : ("/onboarding" as Href);
}
