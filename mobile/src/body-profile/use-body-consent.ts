import type { BodyConsentView } from "../../../domain/body-consent.ts";
import { useAuth } from "../auth/auth-context";

/** 마지막으로 읽은 `/api/me`의 몸 정보 동의 둘 (design-v3 47.1). 아직 읽지 못했으면 null */
export function useBodyConsent(): BodyConsentView | null {
  const { session } = useAuth();
  return session.kind === "signed-in" && session.me !== null
    ? session.me.bodyConsent
    : null;
}
