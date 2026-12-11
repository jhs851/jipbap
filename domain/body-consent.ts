/**
 * 몸 정보 동의 둘의 문구 버전과 상태 (v3 묶음 나 B3-40, docs/api-v3.md 8.2, decisions 325행). 순수 값만 둔다. 앱도 import한다.
 *
 * - ① 몸 정보 저장 동의 (`body_storage`): 몸 정보·몸무게 기록·건강 앱 값을 서버에 저장한다. 거두면 그것을 모두 지우고 ②도 거둔다.
 * - ② 몸 정보 AI 전송 동의 (`body_ai`): 저장된 몸 정보와 몸무게 기록을 대화에서 AI(Anthropic, 미국)로 보낸다.
 *   ①이 유효하고 AI 켜짐 + AI 첫 사용 동의가 유효할 때만 줄 수 있다 (묶음 나 팀 기본값 3).
 *
 * 문구 버전을 올리는 순서는 AI 동의와 같다 (domain/ai-consent.ts, 설계 7.1). 받는 목록 안의 버전에 동의했고 거두지 않았으면 유효하다.
 *
 * **첫 버전은 B3-47(묶음 나 첫 배포)에서 D3-16 문구와 같은 날짜로 넣는다.** 그 전에는 받는 목록이 비어 있어
 * 동의 주소가 늘 invalid_input이다 — 운영에서 몸 정보 저장이 켜지지 않는다 (공통 사실 5, api-v3 8.2).
 * 버전 값은 domain/body-consent-versions.ts에 따로 둔다(테스트는 그 모듈을 vi.mock으로 바꿔 버전을 넣는다).
 * E2E 서버(섞임 검사·Maestro)에서만 시험 버전 하나를 더 받는다 (심바 2026-12-07, B3-40 후속 (가)).
 */
import {
  BODY_AI_CONSENT_VERSION,
  BODY_AI_CONSENT_VERSIONS,
  BODY_CONSENT_E2E_VERSION,
  BODY_STORAGE_CONSENT_VERSION,
  BODY_STORAGE_CONSENT_VERSIONS,
} from "./body-consent-versions.ts";

/** consent_records.kind (B3-13의 ai, B3-40의 ①·②, 묶음 라 B3-50의 쿠팡 위험 안내 auto_cart, 묶음 바 B3-75의 말로 시키기 기록 assistant_log). */
export const CONSENT_KINDS = [
  "ai",
  "body_storage",
  "body_ai",
  "auto_cart",
  // 말로 시키기 기록 (묶음 바 B3-75, api-v3 19.5)
  "assistant_log",
] as const;

export type ConsentKind = (typeof CONSENT_KINDS)[number];

/** 몸 정보 동의 둘의 종류. */
export type BodyConsentKind = Extract<ConsentKind, "body_storage" | "body_ai">;

/**
 * 동의 하나의 상태 (`GET /api/me`의 bodyConsent).
 * - none: 동의한 적 없음 또는 거둠
 * - agreed: 거두지 않았고 버전이 받는 목록 안 (유효)
 * - outdated: 거두지 않았지만 버전이 받는 목록 밖 (문구가 바뀌어 다시 동의 전). ①이면 읽기만 되고 새로 저장할 수 없다
 */
export const BODY_CONSENT_STATUSES = ["none", "agreed", "outdated"] as const;

export type BodyConsentStatus = (typeof BODY_CONSENT_STATUSES)[number];

/** `GET /api/me`의 bodyConsent 한 칸. version은 앱이 보여 줄 지금 문구 버전(아직 없으면 null). */
export type BodyConsentState = {
  status: BodyConsentStatus;
  version: string | null;
};

/** `GET /api/me`의 bodyConsent. */
export type BodyConsentView = {
  storage: BodyConsentState;
  ai: BodyConsentState;
};

/** 한 종류의 버전: 받는 목록과 `/api/me`가 알려 줄 지금 문구 버전(없으면 null). */
export type BodyConsentVersions = {
  accepted: readonly string[];
  current: string | null;
};

/**
 * 그 종류의 버전. e2e가 참이면(E2E 서버, data/body-consent.ts가 정함) 시험 버전 BODY_CONSENT_E2E_VERSION도 받고,
 * 지금 문구 버전이 아직 없으면(B3-47 전) 시험 버전을 지금 버전으로 알린다. 운영·개발 서버(e2e 거짓)는 목록 그대로다.
 * devVersion이 있으면(개발 서버의 실제 AI 확인, data/body-consent-dev-version.ts가 정함) 그 버전을 같은 방식으로 더한다.
 * 둘은 겹치지 않는다: e2e가 참이면 devVersion은 보지 않는다.
 */
export function bodyConsentVersionsOf(
  kind: BodyConsentKind,
  options: { e2e: boolean; devVersion?: string | null },
): BodyConsentVersions {
  const accepted =
    kind === "body_storage"
      ? BODY_STORAGE_CONSENT_VERSIONS
      : BODY_AI_CONSENT_VERSIONS;
  const current =
    kind === "body_storage"
      ? BODY_STORAGE_CONSENT_VERSION
      : BODY_AI_CONSENT_VERSION;
  const extra = options.e2e
    ? BODY_CONSENT_E2E_VERSION
    : (options.devVersion ?? null);
  if (extra === null) return { accepted, current };
  return {
    accepted: [...accepted, extra],
    current: current ?? extra,
  };
}

/** 앱이 보낸 동의 버전을 받는가. */
export function isAcceptedBodyConsentVersion(
  versions: BodyConsentVersions,
  version: unknown,
): version is string {
  return typeof version === "string" && versions.accepted.includes(version);
}

/**
 * 거두지 않은 동의 줄들의 버전으로 상태를 정한다. 받는 목록 안의 버전이 하나라도 있으면 agreed,
 * 거두지 않은 줄이 있지만 모두 목록 밖이면 outdated, 거두지 않은 줄이 없으면 none.
 */
export function bodyConsentStatusOf(
  versions: BodyConsentVersions,
  unwithdrawnVersions: readonly string[],
): BodyConsentStatus {
  if (unwithdrawnVersions.length === 0) return "none";
  return unwithdrawnVersions.some((version) =>
    versions.accepted.includes(version),
  )
    ? "agreed"
    : "outdated";
}
