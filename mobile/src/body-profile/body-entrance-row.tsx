import { router } from "expo-router";
import { PushRow } from "../ui/push-row";
import { ENTRANCE_RECOMMEND } from "./body-consent-messages";
import {
  BODY_PROFILE_PATH,
  ONBOARDING_STORAGE_CONSENT_PATH,
  storageConsentHref,
} from "./body-consent-paths";
import { useBodyConsent } from "./use-body-consent";

type BodyEntranceRowProps = {
  place: "settings" | "onboarding";
};

/**
 * 하루 영양 기준 묶음의 셋째 칸, 몸 정보 입구 (docs/design-v3/18-body-profile.md 48.1). AI가 꺼진 사람에게도 같다.
 * - `/api/me`의 bodyConsent.storage.version이 null이면 칸이 없다 (47.1, B3-47 전의 운영·개발 서버)
 * - ① none·outdated: ① 시트 (48.1 이동 표). agreed: 설정은 몸 정보 화면, 온보딩은 입력 화면(F3-29가 채울 곳)
 * - 라벨: 지금은 늘 **몸 정보로 추천받기**. 마지막으로 읽은 `GET /api/body-profile`에 몸 정보가 있으면 **몸 정보**(ink)로
 *   바꾸는 일은 F3-29가 채울 곳 (몸 정보를 읽는 곳이 F3-29에 생긴다)
 */
export function BodyEntranceRow({ place }: BodyEntranceRowProps) {
  const consent = useBodyConsent();
  if (consent === null || consent.storage.version === null) return null;
  const needsConsent = consent.storage.status !== "agreed";

  function open() {
    if (place === "onboarding") {
      if (needsConsent) router.push(ONBOARDING_STORAGE_CONSENT_PATH);
      // agreed: 입력 화면(48.3)이 온보딩 위로 — F3-29가 채울 곳
      return;
    }
    router.push(needsConsent ? storageConsentHref("entry") : BODY_PROFILE_PATH);
  }

  return (
    <PushRow
      label={ENTRANCE_RECOMMEND}
      labelTone="accent"
      value=""
      accessibilityLabel={ENTRANCE_RECOMMEND}
      onPress={open}
      testID="body-entrance"
    />
  );
}
