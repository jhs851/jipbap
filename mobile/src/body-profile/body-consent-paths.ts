import type { Href } from "expo-router";

/**
 * 몸 정보 동의 시트와 몸 정보 화면의 주소 (design-v3 47.2·48.1). 설정 탭의 Stack에 둔다.
 * ① 시트의 `from`: `entry`는 설정의 몸 정보 칸(동의하면 몸 정보 화면으로), `screen`은 몸 정보 화면 안(동의하면 닫기만).
 * 온보딩의 ① 시트는 로그인 묶음의 `/body-storage-consent`다 (`from=screen`이면 온보딩 위 입력 화면에서 연 것).
 */
export const BODY_PROFILE_PATH = "/settings/body-profile" as Href;

export function storageConsentHref(from: "entry" | "screen"): Href {
  return `/settings/body-storage-consent?from=${from}` as Href;
}

export const AI_CONSENT_PATH = "/settings/body-ai-consent" as Href;

export const ONBOARDING_STORAGE_CONSENT_PATH = "/body-storage-consent" as Href;

/** 온보딩 위 입력 화면에서 저장하려다 연 ① 시트 (동의하면 닫기만, 입력 화면이 저장을 이어서 한다) */
export const ONBOARDING_STORAGE_CONSENT_SCREEN_PATH =
  "/body-storage-consent?from=screen" as Href;
