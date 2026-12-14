import { createContext, use } from "react";
import type { HostInstance } from "react-native";

/**
 * 설정 묶음 안 알림 줄이 대화 막대 밑에 걸리면 보이게 스크롤하는 함수 (v2 14.5 "알림 줄 자리", design-v3 58.0과 같은 규칙).
 * 설정 화면(값을 읽은 뒤)이 준다. 주는 곳이 없으면 null (스크롤하지 않는다).
 */
export const SettingsRevealContext = createContext<
  ((view: HostInstance) => void) | null
>(null);

export function useSettingsReveal(): ((view: HostInstance) => void) | null {
  return use(SettingsRevealContext);
}
