import { router } from "expo-router";

/** 동의 시트가 닫힌 까닭 (design-v3 54.3 동작·실패 표) */
export type AutoCartConsentOutcome = "agreed" | "declined" | "disabled";

let settle: ((outcome: AutoCartConsentOutcome) => void) | null = null;

/**
 * 장보기의 "모두 담기"에서 동의 시트를 띄우고, 닫힐 때의 결과를 기다린다 (54.2 "누르면" → 54.3).
 * 시트는 장보기 탭 Stack의 `auto-cart-consent` 화면이다(iOS 시트, 33.2와 같은 설정).
 */
export function askAutoCartConsent(
  serverVersion: string,
): Promise<AutoCartConsentOutcome> {
  settle?.("declined");
  return new Promise((resolve) => {
    settle = resolve;
    router.push({
      pathname: "/shopping/auto-cart-consent",
      params: { serverVersion },
    });
  });
}

/** 시트가 결과를 알린다. 이미 알렸으면(쓸어 닫기 뒤의 정리 등) 아무것도 하지 않는다 */
export function settleAutoCartConsent(outcome: AutoCartConsentOutcome): void {
  const current = settle;
  settle = null;
  current?.(outcome);
}
