import { useColorScheme } from "react-native";
import { type Colors, color } from "./tokens";

/**
 * 아이폰의 화면 모드에 맞는 색 한 벌 (docs/design-v2.md 1.4).
 * 앱 안에 화면 모드를 바꾸는 항목은 없다. 쓰는 중에 설정이 바뀌면 다시 그려져 바로 따른다.
 */
export function useColors(): Colors {
  return useColorScheme() === "dark" ? color.dark : color.light;
}
