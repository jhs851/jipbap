import { BodyConsentSheet } from "../../../body-profile/body-consent-sheet";

/** ② 몸 정보 AI 전송 동의 시트, 설정에서 (design-v3 47.3-1). 설정 탭의 화면 쌓임 위에 뜬다. */
export default function BodyAiConsentRoute() {
  return <BodyConsentSheet kind="body_ai" />;
}
