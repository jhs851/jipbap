import type { Href } from "expo-router";
import type { AssistantTab } from "./assistant-messages";

/** 지금 주소가 어느 탭인가 (탭마다 막대의 예시가 다르다, 16.1) */
export function tabOfPath(pathname: string): AssistantTab {
  if (pathname.startsWith("/shopping")) return "shopping";
  if (pathname.startsWith("/recipes")) return "recipes";
  if (pathname.startsWith("/settings")) return "settings";
  return "plan";
}

/** 그 탭의 화면 쌓임 위에 여는 대화 시트의 주소 (탭마다 자기 Stack, 1.1) */
export const TALK_PATHS: Record<AssistantTab, Href> = {
  plan: "/talk",
  shopping: "/shopping/talk",
  recipes: "/recipes/talk",
  settings: "/settings/talk",
};

/** 그 탭의 첫 화면 주소 */
export const TAB_PATHS: Record<AssistantTab, Href> = {
  plan: "/",
  shopping: "/shopping",
  recipes: "/recipes",
  settings: "/settings",
};
