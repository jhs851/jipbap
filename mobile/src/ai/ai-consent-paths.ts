import type { Href } from "expo-router";
import type { AssistantTab } from "../assistant/assistant-messages";

/**
 * 그 탭의 화면 쌓임 위에 여는 동의 시트의 주소 (design-v3 33장). 대화 시트처럼 탭마다 자기 Stack에 둔다.
 * 설정 AI 묶음의 "동의하고 켜기"는 `from=settings`를 붙인다 (동의해도 대화 시트를 열지 않는다, 33.1).
 */
export const CONSENT_PATHS: Record<AssistantTab, string> = {
  plan: "/ai-consent",
  shopping: "/shopping/ai-consent",
  recipes: "/recipes/ai-consent",
  settings: "/settings/ai-consent",
};

export function consentHref(tab: AssistantTab, from: "bar" | "settings"): Href {
  return `${CONSENT_PATHS[tab]}?from=${from}` as Href;
}
