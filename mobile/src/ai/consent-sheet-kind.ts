/**
 * AI 동의 시트의 판 (design-v3 33.2, 60.7).
 * - consent: 보통 동의 (처음·거둔 뒤)
 * - reconsent-photo: 다시 동의 판 1. 옛 버전에만 동의했고 서버는 그 동의로 다른 AI를 받는 동안(B3-71 1단계), 사진으로 채우기에서만
 * - reconsent: 다시 동의 판 2. 서버가 동의 전으로 보는데(required) 동의한 버전이 있음(B3-71 3단계 뒤)
 * 사진으로 채우기는 판을 주소(variant)로 넘긴다. 대화 막대·설정은 넘기지 않으므로 /api/me로 정한다.
 */
import type { MeView } from "../../../domain/api-responses.ts";

export type ConsentSheetKind = "consent" | "reconsent-photo" | "reconsent";

export function consentSheetKindOf(
  variant: string | undefined,
  me: MeView | null,
): ConsentSheetKind {
  if (variant === "consent" || variant === "reconsent-photo") return variant;
  if (variant === "reconsent") return "reconsent";
  const consent = me?.aiConsent;
  return consent?.required === true &&
    consent.agreedVersion !== undefined &&
    consent.agreedVersion !== null
    ? "reconsent"
    : "consent";
}
