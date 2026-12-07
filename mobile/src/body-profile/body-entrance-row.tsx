import { router } from "expo-router";
import { PushRow } from "../ui/push-row";
import { ENTRANCE_RECOMMEND } from "./body-consent-messages";
import {
  BODY_PROFILE_PATH,
  ONBOARDING_STORAGE_CONSENT_PATH,
  storageConsentHref,
} from "./body-consent-paths";
import { ENTRANCE_PROFILE } from "./body-profile-messages";
import { bodyInputHref } from "./body-profile-paths";
import { useBodyConsent } from "./use-body-consent";

type BodyEntranceRowProps = {
  place: "settings" | "onboarding";
};

/**
 * 하루 영양 기준 묶음의 셋째 칸, 몸 정보 입구 (docs/design-v3/18-body-profile.md 48.1). AI가 꺼진 사람에게도 같다.
 * - `/api/me`의 bodyConsent.storage.version이 null이면 칸이 없다 (47.1, B3-47 전의 운영·개발 서버)
 * - 설정: ① none이면 ① 시트, outdated·agreed면 시트 없이 몸 정보 화면 (decisions 362행: 다시 동의 전인 사람도 화면에서 거둘 수 있게)
 * - 온보딩: ① none·outdated면 ① 시트, agreed면 바로 입력 화면 (온보딩에는 거둘 자리가 없고 다시 동의 없이는 저장할 수 없다)
 * - 설정의 라벨은 ① 상태만으로: none이면 **몸 정보로 추천받기**(accent), agreed·outdated면 **몸 정보**(ink).
 *   설정 첫 화면은 몸 정보를 읽지 않아 몸 정보가 있는지로 가르면 앱을 새로 연 뒤 틀린다 (48.1, F3-29 캡처 뒤 고침).
 *   온보딩은 늘 **몸 정보로 추천받기**
 */
export function BodyEntranceRow({ place }: BodyEntranceRowProps) {
  const consent = useBodyConsent();
  if (consent === null || consent.storage.version === null) return null;
  const status = consent.storage.status;
  const agreedOnce = place === "settings" && status !== "none";
  const label = agreedOnce ? ENTRANCE_PROFILE : ENTRANCE_RECOMMEND;

  function open() {
    if (place === "onboarding") {
      router.push(
        status === "agreed"
          ? bodyInputHref("onboarding")
          : ONBOARDING_STORAGE_CONSENT_PATH,
      );
      return;
    }
    router.push(
      status === "none" ? storageConsentHref("entry") : BODY_PROFILE_PATH,
    );
  }

  return (
    <PushRow
      label={label}
      labelTone={agreedOnce ? "ink" : "accent"}
      value=""
      accessibilityLabel={label}
      onPress={open}
      testID="body-entrance"
    />
  );
}
