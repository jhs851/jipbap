/**
 * 사진으로 영양 채우기 문구 (docs/design-v3/30-photo-nutrition.md 60장). 명세의 굵은 글자 그대로다.
 * `{운영자}`는 auth-messages의 OPERATOR.
 */
import { OPERATOR } from "../auth/auth-messages";

/** 칸 (60.1) */
export const PHOTO_FILL_LABEL = "사진으로 채우기";
export const PHOTO_FILL_HINT =
  "두 번 탭하면 포장지 영양성분표를 찍거나 골라 네 칸을 채웁니다";
export const PHOTO_FILL_DISABLED_LABEL = "사진으로 채우기 · 꺼짐";
export const PHOTO_FILL_DISABLED_READER = "사진으로 채우기, 꺼짐";
export const PHOTO_FILL_NEEDS_UNIT = "단위를 고르면 쓸 수 있습니다.";
export const PHOTO_FILL_DISABLED_ALERT = {
  title: "사진으로 채우기가 꺼져 있습니다",
  body: `AI 기능은 ${OPERATOR}가 켜 준 사람만 쓸 수 있습니다. 쓰고 싶으면 ${OPERATOR}에게 요청해 주세요. 영양 값은 포장지를 보고 직접 넣을 수 있습니다.`,
  ok: "확인",
} as const;

/** 액션 시트 (60.2). 제목·설명 줄은 두지 않는다. 취소는 showOptionsSheet가 붙인다 */
export const TAKE_PHOTO = "사진 찍기";
export const CHOOSE_PHOTO = "사진에서 고르기";

/** 읽는 중 (60.3) */
export const READING = "사진을 읽는 중…";
export const READING_LONG = "사진을 읽는 중… 조금 더 걸립니다.";
export const READING_ANNOUNCE = "사진을 읽는 중";
export const STOP = "그만두기";

/** 결과 (60.4). 출처 칸에 채우는 낱말은 15.6 안내 글자와 같다 */
export const PHOTO_SOURCE = "제품 포장 표기";
export const FILLED =
  "사진에서 읽어 영양 칸을 채웠습니다. 포장지와 같은지 확인하고 저장해 주세요.";
export const UNDO = "되돌리기";

export function sameBasisLine(label: string): string {
  return `포장지 표도 ${label}당이라 그대로 넣었습니다.`;
}

export function sameCountLine(label: string, basis: string): string {
  return `포장지 표는 ${label}당입니다. ${basis}당 값을 그대로 넣었습니다.`;
}

export function convertedLine(label: string, basis: string): string {
  return `포장지 표는 ${label}당입니다. ${basis}당으로 바꿔 넣었습니다.`;
}

export function unitChangedLine(before: string, after: string): string {
  return `단위를 바꿔 영양 칸의 기준이 ${before}당에서 ${after}당으로 달라졌습니다. 다시 사진으로 채우거나 값을 고쳐 주세요.`;
}

/** 읽지 못함과 실패 (60.5) */
export const UNREADABLE =
  "영양성분표를 읽지 못했습니다. 표 전체가 밝고 반듯하게 나오도록 다시 찍어 주세요.";
export const PARTIAL =
  "열량·탄수화물·단백질·지방 네 값을 모두 읽지 못해 채우지 않았습니다. 표 전체가 나오게 다시 찍거나 직접 넣어 주세요.";
export function notConvertibleLine(
  label: string,
  basis: string,
  fillableUnit: "g" | "ml" | null,
): string {
  const head = `포장지 표는 ${label}당이라 ${basis}당으로 바꿀 수 없어 채우지 않았습니다.`;
  if (fillableUnit === "g") {
    return `${head} ${basis}의 무게를 알면 직접 계산해 넣거나, 단위를 g으로 고르면 채울 수 있습니다.`;
  }
  if (fillableUnit === "ml")
    return `${head} 단위를 ml로 고르면 채울 수 있습니다.`;
  return head;
}
export const PHOTO_UNSUPPORTED =
  "이 사진은 보낼 수 없습니다. 다른 사진을 찍거나 골라 주세요.";
export const PHOTO_OFFLINE =
  "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";
export const PHOTO_FAILED =
  "사진을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const PHOTO_AI_DISABLED = `${OPERATOR}가 AI를 꺼서 사진을 읽지 못했습니다. 영양 값은 직접 넣을 수 있습니다.`;

/** 카메라 권한 (60.8) */
export const CAMERA_DENIED =
  "카메라 권한이 꺼져 있어 찍을 수 없습니다. 사진에서 고르기는 쓸 수 있습니다.";
export const OPEN_SETTINGS = "아이폰 설정 열기";
export const NO_CAMERA =
  "이 기기에서는 카메라를 쓸 수 없습니다. 사진에서 고르기를 써 주세요.";

/**
 * 읽은 값 줄 (60.4 2번, 60.5): `읽은 값: 120 kcal · 단백질 24 g · 탄수 3 g · 지방 1.5 g`. 못 읽은 값(null)은 뺀다.
 * 숫자는 재료 영양 숫자 모양(소수 둘째 자리까지, 끝의 0을 뗌)
 */
export function readValuesLine(
  read: {
    kcal: number | null;
    proteinG: number | null;
    carbG: number | null;
    fatG: number | null;
  },
  format: (value: number) => string,
): string | null {
  const parts = [
    read.kcal === null ? null : `${format(read.kcal)} kcal`,
    read.proteinG === null ? null : `단백질 ${format(read.proteinG)} g`,
    read.carbG === null ? null : `탄수 ${format(read.carbG)} g`,
    read.fatG === null ? null : `지방 ${format(read.fatG)} g`,
  ].filter((part) => part !== null);
  return parts.length === 0 ? null : `읽은 값: ${parts.join(" · ")}`;
}
