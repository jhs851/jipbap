import "server-only";

/**
 * 포장지 영양성분표 사진 판독 (v3 묶음 바 B3-70, docs/api-v3.md 15장). `POST /api/ingredients/nutrition-photo`가 부른다.
 *
 * 순서: 본문 모양 검사(틀리면 invalid_input) → base64 풀기 → 크기·형식 검사(photo_unsupported) → 사진 정보 떼기
 * → AI 한 번 → 결과를 재료 단위 기준으로 (domain/photo-nutrition.ts).
 *
 * - **아무것도 저장하지 않는다.** 사진은 이 함수의 메모리에만 있고 AI로 보낸 뒤 버린다. DB에 쓰는 것은 AI 사용량 한 줄뿐이다
 *   (askModel 쪽, data/ai/photo-nutrition-model.ts). 읽은 값도 저장하지 않는다: 앱이 폼에 채우고 사람이 확인해 저장한다(★8).
 * - 사용자 데이터(재료·레시피)를 읽지 않는다. 그래서 두 사용자 섞임 대상이 아니다(B3-70 7번).
 * - AI 쪽 예외(서비스 오류·시간 넘음·키 없음)는 ai_failed다. 서버 로그에 사유 이름만 남긴다(사진·숫자는 남기지 않는다).
 */
import { Buffer } from "node:buffer";
import type { UserId } from "../domain/account.ts";
import { INGREDIENT_UNITS, type IngredientUnit } from "../domain/ingredient.ts";
import {
  PHOTO_MAX_BYTES,
  PHOTO_MEDIA_TYPES,
  type PhotoMediaType,
  type PhotoNutritionResult,
  photoNutritionResultOf,
  sniffPhotoMediaType,
  stripPhotoMetadata,
} from "../domain/photo-nutrition.ts";
import {
  type AskPhotoNutritionModel,
  buildPhotoNutritionPrompt,
  PHOTO_NUTRITION_SYSTEM,
} from "./ai/photo-nutrition-model.ts";

/** 본문 `{ unit, photo: { mediaType, base64 } }`을 읽는다. 모양이 틀리면 null. */
export function readPhotoNutritionInput(body: Record<string, unknown>): {
  unit: IngredientUnit;
  mediaType: PhotoMediaType;
  base64: string;
} | null {
  const unit = INGREDIENT_UNITS.find((item) => item === body.unit);
  const photo = body.photo;
  if (unit === undefined) return null;
  if (typeof photo !== "object" || photo === null || Array.isArray(photo)) {
    return null;
  }
  const { mediaType, base64 } = photo as Record<string, unknown>;
  const type = PHOTO_MEDIA_TYPES.find((item) => item === mediaType);
  if (type === undefined || typeof base64 !== "string") return null;
  return { unit, mediaType: type, base64 };
}

const BASE64 =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** base64를 엄격하게 푼다 (공백·URL용 글자·잘못된 채움은 거절). 틀리면 null. */
function decodeBase64(text: string): Uint8Array | null {
  if (text.length === 0 || !BASE64.test(text)) return null;
  return new Uint8Array(Buffer.from(text, "base64"));
}

export async function readNutritionPhoto(
  input: { unit: IngredientUnit; mediaType: PhotoMediaType; base64: string },
  context: { userId: UserId; askModel: AskPhotoNutritionModel },
): Promise<PhotoNutritionResult> {
  const { userId, askModel } = context;
  // 풀기 전에 글자 수로 먼저 거른다 (base64 4글자 = 3바이트)
  if (input.base64.length > Math.ceil(PHOTO_MAX_BYTES / 3) * 4) {
    return { ok: false, reason: "photo_unsupported" };
  }
  const bytes = decodeBase64(input.base64);
  if (bytes === null || bytes.length > PHOTO_MAX_BYTES) {
    return { ok: false, reason: "photo_unsupported" };
  }
  if (sniffPhotoMediaType(bytes) !== input.mediaType) {
    return { ok: false, reason: "photo_unsupported" };
  }
  const stripped = stripPhotoMetadata(bytes, input.mediaType);
  if (stripped === null) return { ok: false, reason: "photo_unsupported" };

  let output: Awaited<ReturnType<AskPhotoNutritionModel>>;
  try {
    output = await askModel({
      userId,
      system: PHOTO_NUTRITION_SYSTEM,
      prompt: buildPhotoNutritionPrompt(input.unit),
      unit: input.unit,
      image: {
        mediaType: input.mediaType,
        base64: Buffer.from(stripped).toString("base64"),
      },
    });
  } catch (error) {
    console.warn(
      `[AI] 사진 영양 판독 실패: ${error instanceof Error ? error.name : "알 수 없음"}`,
    );
    return { ok: false, reason: "ai_failed" };
  }
  return photoNutritionResultOf(output, input.unit);
}
