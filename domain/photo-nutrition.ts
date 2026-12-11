/**
 * 포장지 영양성분표 사진으로 재료 영양 채우기의 순수 규칙 (v3 묶음 바 B3-70, docs/api-v3.md 15장, design-v3 60장).
 *
 * - 사진: JPEG·PNG만, 풀어서 PHOTO_MAX_BYTES 이하. 앞 바이트(파일 서명)가 밝힌 형식과 같아야 한다.
 *   AI로 보내기 전에 위치 등 사진 정보(JPEG APP1 Exif·XMP, APP13 IPTC, 주석 / PNG eXIf·tEXt·zTXt·iTXt)를 뗀다
 *   (stripPhotoMetadata). 앱도 떼고 보내지만(design-v3 60.2), 서버가 한 번 더 막는다.
 * - AI는 표에 적힌 숫자와 기준을 **그대로** 돌려준다. 단위 기준 환산은 이 파일이 한다 (B3-70 3번).
 *   무게(g)끼리, 부피(ml)끼리, 같은 낱개 단위끼리만 바꾼다. 무게 ↔ 부피, 무게 ↔ 낱개는 바꾸지 않는다 (design-v3 60.0-3).
 * - 네 값(kcal·탄수·단백질·지방) 중 하나라도 못 읽으면 채울 값을 주지 않는다 (v2 15.6 "모두 넣거나 모두 비움").
 *
 * DB도 네트워크도 쓰지 않는다. 사진 바이트는 Uint8Array로 받는다(base64 풀기는 data/photo-nutrition.ts).
 */
import { z } from "zod";
import type { IngredientUnit } from "./ingredient.ts";
import { isMeasuredUnit } from "./ingredient.ts";
import {
  type IngredientNutrition,
  NUTRITION_LIMITS,
  type NutritionBasis,
  nutritionBasisOf,
} from "./ingredient-nutrition.ts";

/** 받는 사진 형식. 앱이 HEIC를 JPEG로 바꿔 보낸다 (design-v3 60.2). */
export const PHOTO_MEDIA_TYPES = ["image/jpeg", "image/png"] as const;
export type PhotoMediaType = (typeof PHOTO_MEDIA_TYPES)[number];

/**
 * 사진 한 장의 최대 크기 (풀어 낸 바이트). 3 MiB다.
 * - base64로 4 MiB(4,194,304자)가 되어 본문 한도(PHOTO_BODY_MAX_BYTES) 안에 든다. Vercel 함수가 받는 본문은 4.5 MB까지다.
 * - Claude API의 사진 한도(한 장 5 MB)보다 작다.
 * 앱은 긴 변 1568 px 안팎의 JPEG로 줄여 보낸다(보통 수백 KB). 표를 읽기에 충분하고 이보다 크면 AI가 어차피 줄인다.
 */
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

/** 사진 판독 요청 본문의 최대 크기 (바이트). base64 사진 + 단위 등 몇십 바이트. 다른 쓰기 요청은 16 KB다. */
export const PHOTO_BODY_MAX_BYTES = 4_300_000;

/** 서버가 AI 답을 기다리는 시간. 앱의 한도(design 토큰 timeout.photoRead 60초)보다 짧아 앱이 먼저 끊지 않게 한다. */
export const PHOTO_READ_TIMEOUT_MS = 50_000;

/** 파일 서명으로 형식을 알아낸다. JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`. 그 밖은 null. */
export function sniffPhotoMediaType(bytes: Uint8Array): PhotoMediaType | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, i) => bytes[i] === byte)) {
    return "image/png";
  }
  return null;
}

/** JPEG에서 떼는 표시: APP1(Exif·XMP, GPS가 여기 든다), APP13(IPTC·Photoshop), COM(주석). */
const JPEG_DROPPED_MARKERS = new Set([0xe1, 0xed, 0xfe]);

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * JPEG의 사진 정보 묶음을 뗀다. 그림 데이터(SOS 뒤)는 그대로 둔다. 모양이 깨졌으면 null.
 * 회전 정보(Orientation)도 APP1에 있어 함께 빠진다. 앱은 회전을 그림에 반영해 다시 저장한 사진을 보낸다(F3-65).
 */
function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    // 표시 앞의 채움 FF를 건너뛴다
    let markerAt = at + 1;
    while (markerAt < bytes.length && bytes[markerAt] === 0xff) markerAt += 1;
    if (markerAt >= bytes.length) return null;
    const marker = bytes[markerAt] as number;
    if (marker === 0xda || marker === 0xd9) {
      // SOS(그림 데이터 시작) 또는 EOI: 나머지는 그대로
      parts.push(bytes.subarray(at));
      return concat(parts);
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      // 길이가 없는 표시
      parts.push(bytes.subarray(at, markerAt + 1));
      at = markerAt + 1;
      continue;
    }
    if (markerAt + 2 >= bytes.length) return null;
    const length =
      ((bytes[markerAt + 1] as number) << 8) | (bytes[markerAt + 2] as number);
    if (length < 2) return null;
    const end = markerAt + 1 + length;
    if (end > bytes.length) return null;
    if (!JPEG_DROPPED_MARKERS.has(marker)) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

/** PNG에서 떼는 덩이: eXIf(Exif, 위치 포함 가능), 글 덩이 셋(XMP·설명 등). */
const PNG_DROPPED_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

/** PNG의 사진 정보 덩이를 뗀다. 모양이 깨졌거나 IEND가 없으면 null. */
function stripPng(bytes: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length =
      (((bytes[at] as number) << 24) >>> 0) +
      ((bytes[at + 1] as number) << 16) +
      ((bytes[at + 2] as number) << 8) +
      (bytes[at + 3] as number);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    if (!PNG_DROPPED_CHUNKS.has(type)) parts.push(bytes.subarray(at, end));
    at = end;
    if (type === "IEND") return concat(parts);
  }
  return null;
}

/** 사진 정보를 뗀 사진. 형식을 모르거나 모양이 깨졌으면 null(보낼 수 없는 사진). */
export function stripPhotoMetadata(
  bytes: Uint8Array,
  mediaType: PhotoMediaType,
): Uint8Array | null {
  return mediaType === "image/jpeg" ? stripJpeg(bytes) : stripPng(bytes);
}

/**
 * AI가 돌려주는 답의 모양 (구조화 출력). 숫자는 표에 적힌 그대로이고, AI는 환산하지 않는다.
 * - isNutritionLabel: 영양성분표가 보이고 숫자를 읽을 수 있는가. 표가 아님·흐림·잘림이면 false.
 * - 네 값: 표의 열량(kcal)·탄수화물·단백질·지방 (g). 표에 없거나 읽을 수 없으면 null.
 * - basisText: 표가 밝힌 기준 글 그대로 (예 "1회 제공량(1스쿱 30 g)", "100 g", "총 내용량(500 ml)").
 * - basisWeight*: 기준의 무게·부피 (예 30, "g"). 기준 글에 없으면 null.
 * - basisCount*: 기준의 낱개 수와 단위 낱말 (예 1, "스쿱"). 기준 글에 없으면 null.
 */
export const PhotoNutritionModelOutput = z.object({
  isNutritionLabel: z.boolean(),
  kcal: z.number().nullable(),
  carbG: z.number().nullable(),
  proteinG: z.number().nullable(),
  fatG: z.number().nullable(),
  basisText: z.string().nullable(),
  basisWeightAmount: z.number().nullable(),
  basisWeightUnit: z.enum(["g", "ml"]).nullable(),
  basisCountAmount: z.number().nullable(),
  basisCountUnit: z.string().nullable(),
});
export type PhotoNutritionModelOutput = z.infer<
  typeof PhotoNutritionModelOutput
>;

/** 포장지 표의 기준. text는 표의 글 그대로, weight·count는 그 글에서 읽은 양 (없으면 null). */
export type PhotoLabelBasis = {
  text: string;
  weight: { amount: number; unit: "g" | "ml" } | null;
  count: { amount: number; unit: string } | null;
};

/** 읽은 네 값. 일부만 읽은 경우 못 읽은 값은 null. */
export type PhotoPartialRead = {
  kcal: number | null;
  proteinG: number | null;
  carbG: number | null;
  fatG: number | null;
};

/**
 * 사진 판독의 결과 (`POST /api/ingredients/nutrition-photo`, api-v3 15.3).
 * - read: 네 값을 모두 읽음. conversion
 *   - same: 표의 기준이 재료 기준과 같아 그대로 (values = read)
 *   - converted: 같은 종류(무게·부피·같은 낱개)라 재료 기준으로 바꿈
 *   - not_convertible: 바꿀 수 없어 채울 값 없음(values null). fillableUnit은 재료 단위를 그것으로 고르면 채울 수 있는 단위(표가 g·ml 기준일 때)
 * - partial: 네 값 중 일부만 읽음. 채울 값을 주지 않는다.
 * - 거절(ok false): unreadable(표가 아님·흐림·잘림·기준을 못 읽음·값이 범위 밖), photo_unsupported(형식·크기·깨진 사진),
 *   ai_failed(AI 실패·시간 넘음·거절·형식 오류).
 */
export type PhotoNutritionResult =
  | {
      ok: true;
      result: "read";
      read: IngredientNutrition;
      label: PhotoLabelBasis;
      ingredientBasis: NutritionBasis;
      conversion: "same" | "converted";
      values: IngredientNutrition;
    }
  | {
      ok: true;
      result: "read";
      read: IngredientNutrition;
      label: PhotoLabelBasis;
      ingredientBasis: NutritionBasis;
      conversion: "not_convertible";
      values: null;
      fillableUnit: "g" | "ml" | null;
    }
  | { ok: true; result: "partial"; read: PhotoPartialRead }
  | {
      ok: false;
      reason: "unreadable" | "photo_unsupported" | "ai_failed";
    };

/** 표의 낱개 낱말을 재료 단위 낱말로 맞춘다. 앞뒤 공백을 떼고, 표에 흔한 "봉지"는 "봉"으로 본다. */
function countUnitOf(word: string): string {
  const trimmed = word.trim();
  return trimmed === "봉지" ? "봉" : trimmed;
}

function isPositiveFinite(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

/** 기준 분량 하나에 들 수 있는 값인가 (0 이상, 입력 상한 이하). 재료 영양 저장 검사와 같은 상한이다. */
function isStorableNutrition(nutrition: IngredientNutrition): boolean {
  const inRange = (value: number, limit: number) =>
    Number.isFinite(value) && value >= 0 && value <= limit;
  return (
    inRange(nutrition.kcal, NUTRITION_LIMITS.kcal) &&
    inRange(nutrition.proteinG, NUTRITION_LIMITS.grams) &&
    inRange(nutrition.carbG, NUTRITION_LIMITS.grams) &&
    inRange(nutrition.fatG, NUTRITION_LIMITS.grams)
  );
}

const roundTo2 = (value: number) => Math.round(value * 100) / 100;

/** 표 기준 → 재료 기준의 곱. 바꿀 수 없으면 null. */
function factorOf(
  label: PhotoLabelBasis,
  basis: NutritionBasis,
): number | null {
  if (isMeasuredUnit(basis.unit)) {
    if (label.weight === null || label.weight.unit !== basis.unit) return null;
    return basis.amount / label.weight.amount;
  }
  if (label.count === null || countUnitOf(label.count.unit) !== basis.unit) {
    return null;
  }
  return basis.amount / label.count.amount;
}

/**
 * AI 답(또는 null = 거절·형식 오류)을 재료 단위 기준의 결과로 바꾼다.
 * 환산은 여기서만 한다: 재료 g·ml면 100 단위당, 그 밖은 1단위당 (domain/ingredient-nutrition.ts nutritionBasisOf).
 */
export function photoNutritionResultOf(
  output: PhotoNutritionModelOutput | null,
  unit: IngredientUnit,
): PhotoNutritionResult {
  if (output === null) return { ok: false, reason: "ai_failed" };
  const read: PhotoPartialRead = {
    kcal: output.kcal,
    proteinG: output.proteinG,
    carbG: output.carbG,
    fatG: output.fatG,
  };
  const values = [read.kcal, read.proteinG, read.carbG, read.fatG];
  if (!output.isNutritionLabel || values.every((value) => value === null)) {
    return { ok: false, reason: "unreadable" };
  }
  if (values.some((value) => value === null)) {
    return { ok: true, result: "partial", read };
  }
  const full = read as IngredientNutrition;
  if (!isStorableNutrition(full)) return { ok: false, reason: "unreadable" };

  const weight =
    isPositiveFinite(output.basisWeightAmount) &&
    output.basisWeightUnit !== null
      ? { amount: output.basisWeightAmount, unit: output.basisWeightUnit }
      : null;
  const countUnit = output.basisCountUnit?.trim() ?? "";
  const count =
    isPositiveFinite(output.basisCountAmount) && countUnit !== ""
      ? { amount: output.basisCountAmount, unit: countUnit }
      : null;
  const text = output.basisText?.trim() ?? "";
  // 기준을 모르면 숫자가 무엇당인지 모른다: 채우지 않는다
  if (text === "" || (weight === null && count === null)) {
    return { ok: false, reason: "unreadable" };
  }
  const label: PhotoLabelBasis = { text, weight, count };
  const ingredientBasis = nutritionBasisOf(unit) as NutritionBasis;

  const factor = factorOf(label, ingredientBasis);
  if (factor === null) {
    return {
      ok: true,
      result: "read",
      read: full,
      label,
      ingredientBasis,
      conversion: "not_convertible",
      values: null,
      fillableUnit:
        weight !== null && weight.unit !== unit ? weight.unit : null,
    };
  }
  const converted: IngredientNutrition = {
    kcal: roundTo2(full.kcal * factor),
    proteinG: roundTo2(full.proteinG * factor),
    carbG: roundTo2(full.carbG * factor),
    fatG: roundTo2(full.fatG * factor),
  };
  // 바꾼 값이 재료 영양 칸에 넣을 수 없는 크기면(예: 표가 1 g당) 숫자를 잘못 읽었다고 본다
  if (!isStorableNutrition(converted)) {
    return { ok: false, reason: "unreadable" };
  }
  return {
    ok: true,
    result: "read",
    read: full,
    label,
    ingredientBasis,
    conversion: factor === 1 ? "same" : "converted",
    values: factor === 1 ? full : converted,
  };
}
