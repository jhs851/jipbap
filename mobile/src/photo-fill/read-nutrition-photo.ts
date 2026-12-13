/**
 * `POST /api/ingredients/nutrition-photo` 사진 판독 (docs/api-v3.md 15.3, design-v3 60.3·60.5).
 * 본문 `{ unit, photo: { mediaType: "image/jpeg", base64 } }`. 앱은 늘 JPEG로 새로 만들어 보낸다 (stack-v2 F.15.2).
 * 한도는 timeout.photoRead 60초 (서버는 50초에 끊는다). 넘으면 ai_failed와 같이 "사진을 읽지 못했습니다" (60.3).
 */
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { PhotoNutritionResult } from "../../../domain/photo-nutrition.ts";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";

type PhotoRead = Extract<PhotoNutritionResult, { ok: true }>;

export type PhotoReadOutcome =
  | { kind: "read"; result: PhotoRead }
  | {
      kind:
        | "unreadable"
        | "photo_unsupported"
        | "ai_failed"
        | "ai_disabled"
        | "ai_consent_required"
        | "ai_reconsent_required"
        | "offline"
        /** 그만두기 (signal로 멈춤) */
        | "stopped";
    };

const REASONS = [
  "unreadable",
  "photo_unsupported",
  "ai_failed",
  "ai_disabled",
  "ai_consent_required",
  "ai_reconsent_required",
  "invalid_input",
  "payload_too_large",
] as const;

export async function readNutritionPhoto(
  unit: IngredientUnit,
  base64: string,
  signal: AbortSignal,
): Promise<PhotoReadOutcome> {
  const result = await requestApi<
    PhotoRead,
    { ok: false; reason: (typeof REASONS)[number] }
  >("/api/ingredients/nutrition-photo", {
    method: "POST",
    body: { unit, photo: { mediaType: "image/jpeg", base64 } },
    rejectionReasons: REASONS,
    timeoutMs: timeout.photoRead,
    signal,
  });
  if (signal.aborted) return { kind: "stopped" };
  if (result.kind === "success") return { kind: "read", result: result.body };
  if (result.kind === "rejected") {
    const reason = result.body.reason;
    // 본문 모양·크기 거절은 사진을 보낼 수 없음과 같은 안내 (60.5)
    if (reason === "invalid_input" || reason === "payload_too_large") {
      return { kind: "photo_unsupported" };
    }
    return { kind: reason };
  }
  return { kind: result.network === true ? "offline" : "ai_failed" };
}
