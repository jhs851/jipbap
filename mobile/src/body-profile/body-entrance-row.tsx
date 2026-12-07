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
import { useBodyProfile } from "./body-profile-requests";
import { useBodyConsent } from "./use-body-consent";

type BodyEntranceRowProps = {
  place: "settings" | "onboarding";
};

/**
 * 하루 영양 기준 묶음의 셋째 칸, 몸 정보 입구 (docs/design-v3/18-body-profile.md 48.1). AI가 꺼진 사람에게도 같다.
 * - `/api/me`의 bodyConsent.storage.version이 null이면 칸이 없다 (47.1, B3-47 전의 운영·개발 서버)
 * - 설정: ① none이면 ① 시트, outdated·agreed면 시트 없이 몸 정보 화면 (decisions 362행: 다시 동의 전인 사람도 화면에서 거둘 수 있게)
 * - 온보딩: ① none·outdated면 ① 시트, agreed면 바로 입력 화면 (온보딩에는 거둘 자리가 없고 다시 동의 없이는 저장할 수 없다)
 * - 설정의 라벨: 마지막으로 읽은 `GET /api/body-profile`에 몸 정보가 있으면 **몸 정보**(ink), 없거나 읽은 적이 없으면
 *   **몸 정보로 추천받기**(accent). 이 칸이 몸 정보를 새로 읽지는 않는다 (틀려도 눌러 보면 바로잡힌다)
 */
export function BodyEntranceRow({ place }: BodyEntranceRowProps) {
  const consent = useBodyConsent();
  const lastRead = useBodyProfile({ enabled: false }).data;
  if (consent === null || consent.storage.version === null) return null;
  const status = consent.storage.status;
  const hasProfile =
    place === "settings" && status !== "none" && lastRead?.profile != null;
  const label = hasProfile ? ENTRANCE_PROFILE : ENTRANCE_RECOMMEND;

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
      labelTone={hasProfile ? "ink" : "accent"}
      value=""
      accessibilityLabel={label}
      onPress={open}
      testID="body-entrance"
    />
  );
}
