import { useColorScheme } from "react-native";
import { useColors } from "../theme/use-colors";

/**
 * 시트 안 묶음의 바탕과 누르는 동안의 바탕 (design-v3 33.2-1). 시트 바탕(surface)과 구분되게
 * 묶음은 밝은 화면 canvas·어두운 화면 surfaceMuted, 누름은 밝은 화면 surfaceMuted·어두운 화면 canvas (묶음 바탕과 달라야 누름이 보인다).
 */
export function useSheetGroupColors(): { group: string; pressed: string } {
  const colors = useColors();
  const dark = useColorScheme() === "dark";
  return dark
    ? { group: colors.surfaceMuted, pressed: colors.canvas }
    : { group: colors.canvas, pressed: colors.surfaceMuted };
}
