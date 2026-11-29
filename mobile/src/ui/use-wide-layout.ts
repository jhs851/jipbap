import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout } from "../theme/tokens";

/**
 * 넓은 배치인지 (docs/design-v2.md 1.16). 창 크기가 바뀔 때마다(접고 펼 때) 다시 판단한다.
 * React Native는 창의 가로 크기 등급(size class)을 주지 않으므로 1.16의 대비 값을 쓴다:
 * 안전 영역 안 창 폭이 `layout.wideAtWidth` 이상이면 넓은 배치.
 */
export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return width - insets.left - insets.right >= layout.wideAtWidth;
}
