import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { useColorScheme } from "react-native";
import { useColors } from "../theme/use-colors";

/**
 * 시스템 부품(내비게이션 막대, 뒤로 버튼)이 읽는 색.
 * iOS에서 막대 단추와 뒤로 버튼의 색(tint)은 `primary`라서 `accent`를 넘긴다 (docs/design-v2.md 1.4).
 * 막대의 바탕과 제목 글자는 iOS 26 이상에서 시스템이 그린다.
 */
export function useNavigationTheme(): Theme {
  const scheme = useColorScheme();
  const colors = useColors();
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.canvas,
      card: colors.canvas,
      text: colors.ink,
      border: colors.line,
      notification: colors.danger,
    },
  };
}
