import { BodyConsentSheet } from "../../body-profile/body-consent-sheet";

/** 온보딩에서 여는 ① 몸 정보 저장 동의 시트 (design-v3 47.2 표 첫 줄). */
export default function OnboardingBodyStorageConsentRoute() {
  return <BodyConsentSheet kind="body_storage" onboarding />;
}
