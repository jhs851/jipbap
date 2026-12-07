import { BodyConsentSheet } from "../../../body-profile/body-consent-sheet";

/** ① 몸 정보 저장 동의 시트 (design-v3 47.2). 설정 탭의 화면 쌓임 위에 뜬다. */
export default function BodyStorageConsentRoute() {
  return <BodyConsentSheet kind="body_storage" />;
}
