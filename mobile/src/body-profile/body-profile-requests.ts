/**
 * 몸 정보·몸무게 기록·공식 추천의 API (docs/api-v3.md 8.5·8.6·8.13, design-v3 48.2~48.4).
 * - 읽기: `GET /api/body-profile`, `GET /api/weight-records`, `GET /api/body-profile/recommendation`
 * - 쓰기: `PUT /api/body-profile`, `POST /api/body-profile/recommendation/apply`
 * - 몸 정보 저장 주소는 ① 없음·다시 동의 전이면 403 body_consent_required (① 시트를 연다, 47.2)
 */
import { useQuery } from "@tanstack/react-query";
import type {
  BodyProfileSuccess,
  TodaySuccess,
  WeightRecordListSuccess,
} from "../../../domain/api-responses.ts";
import type {
  BodyProfileReadView,
  WeightRecordView,
} from "../../../domain/body-profile.ts";
import type {
  BodyFieldError,
  BodyProfileField,
} from "../../../domain/body-profile-input.ts";
import type {
  BodyRecommendationRejection,
  BodyRecommendationResult,
  BodyRecommendationView,
} from "../../../domain/body-recommendation.ts";
import { requestApi } from "../api/request-api";

export const BODY_PROFILE_QUERY_KEY = ["body-profile"] as const;
export const WEIGHT_RECORDS_QUERY_KEY = ["weight-records"] as const;
export const RECOMMENDATION_QUERY_KEY = ["body-recommendation"] as const;
const SERVER_TODAY_QUERY_KEY = ["server-today"] as const;

/** enabled: false면 새로 읽지 않고 마지막으로 읽은 값만 본다 (설정 칸의 라벨, 48.1) */
export function useBodyProfile({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: BODY_PROFILE_QUERY_KEY,
    enabled,
    queryFn: async (): Promise<BodyProfileReadView> => {
      const result = await requestApi<BodyProfileSuccess>("/api/body-profile");
      if (result.kind !== "success") {
        throw new Error("몸 정보를 불러오지 못했다");
      }
      return result.body.view;
    },
  });
}

export function useWeightRecords() {
  return useQuery({
    queryKey: WEIGHT_RECORDS_QUERY_KEY,
    queryFn: async (): Promise<WeightRecordView[]> => {
      const result = await requestApi<WeightRecordListSuccess>(
        "/api/weight-records",
      );
      if (result.kind !== "success") {
        throw new Error("몸무게 기록을 불러오지 못했다");
      }
      return result.body.view;
    },
  });
}

/**
 * 서버의 오늘 (한국 날짜). 나이·태어난 해 범위·목표 날짜를 서버와 같은 날로 계산한다.
 * 온보딩(로그인 묶음)에는 보던 주 맥락이 없어 따로 읽는다.
 */
export function useServerToday(): string | null {
  const query = useQuery({
    queryKey: SERVER_TODAY_QUERY_KEY,
    queryFn: async (): Promise<string> => {
      const result = await requestApi<TodaySuccess>("/api/today");
      if (result.kind !== "success") throw new Error("오늘을 묻지 못했다");
      return result.body.today;
    },
  });
  return query.data ?? null;
}

/**
 * 공식 추천 (48.4). 화면에 들어올 때마다 새로 읽고, 다시 나타나도 다시 읽지 않는다 (보고 있던 숫자가 저장 직전에 바뀌지 않게).
 * 화면을 떠나면 버린다(gcTime 0) — 다음에 들어오면 새로 읽는다.
 */
export function useBodyRecommendation() {
  return useQuery({
    queryKey: RECOMMENDATION_QUERY_KEY,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnReconnect: false,
    queryFn: async (): Promise<BodyRecommendationResult> => {
      const result = await requestApi<
        { ok: true; view: BodyRecommendationView },
        BodyRecommendationRejection
      >("/api/body-profile/recommendation", {
        rejectionReasons: [
          "no_body_profile",
          "no_current_weight",
          "age_out_of_range",
        ],
      });
      if (result.kind === "unexpected") {
        throw new Error("추천을 불러오지 못했다");
      }
      return result.body;
    },
  });
}

/** `PUT /api/body-profile` 본문 (api-v3 8.5). 숫자는 JSON 숫자, 빈 칸은 보내지 않는다 */
export type BodyProfileBody = Record<string, unknown>;

export type SaveBodyProfileOutcome =
  | { kind: "saved" }
  | { kind: "invalid"; errors: BodyFieldError<BodyProfileField>[] }
  | { kind: "consent_required" }
  | { kind: "failed" };

export async function saveBodyProfile(
  body: BodyProfileBody,
): Promise<SaveBodyProfileOutcome> {
  const result = await requestApi<
    { ok: true },
    | {
        ok: false;
        reason: "invalid_input";
        errors: BodyFieldError<BodyProfileField>[];
      }
    | { ok: false; reason: "body_consent_required" }
  >("/api/body-profile", {
    method: "PUT",
    body,
    rejectionReasons: ["invalid_input", "body_consent_required"],
  });
  if (result.kind === "success") return { kind: "saved" };
  if (result.kind === "unexpected") return { kind: "failed" };
  if (result.body.reason === "body_consent_required") {
    return { kind: "consent_required" };
  }
  // 400 invalid_input(본문 모양)은 errors가 없다: 칸 문구를 낼 수 없으니 실패와 같게
  return Array.isArray(result.body.errors)
    ? { kind: "invalid", errors: result.body.errors }
    : { kind: "failed" };
}

export type ApplyRecommendationOutcome =
  | { kind: "saved" }
  | { kind: "changed"; view: BodyRecommendationView }
  | { kind: "out_of_range" }
  | { kind: "unavailable"; result: BodyRecommendationRejection }
  | { kind: "failed" };

export async function applyBodyRecommendation(
  kcal: number,
  proteinG: number,
): Promise<ApplyRecommendationOutcome> {
  const result = await requestApi<
    { ok: true },
    | BodyRecommendationRejection
    | {
        ok: false;
        reason: "recommendation_changed";
        view: BodyRecommendationView;
      }
    | { ok: false; reason: "recommendation_out_of_range" }
  >("/api/body-profile/recommendation/apply", {
    method: "POST",
    body: { kcal, proteinG },
    rejectionReasons: [
      "recommendation_changed",
      "recommendation_out_of_range",
      "no_body_profile",
      "no_current_weight",
      "age_out_of_range",
    ],
  });
  if (result.kind === "success") return { kind: "saved" };
  if (result.kind === "unexpected") return { kind: "failed" };
  const rejection = result.body;
  if (rejection.reason === "recommendation_changed") {
    return { kind: "changed", view: rejection.view };
  }
  if (rejection.reason === "recommendation_out_of_range") {
    return { kind: "out_of_range" };
  }
  return { kind: "unavailable", result: rejection };
}
