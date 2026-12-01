import { View } from "react-native";
import { useColors } from "../theme/use-colors";

/**
 * 기기의 세션 값을 읽거나 /api/me를 기다리는 동안 (design-v3 31.2: 시스템 시작 화면이 남는다, 최대 15초).
 * 시작 화면이 사라진 뒤에도 같은 바탕만 보인다. 글자·뼈대를 그리지 않는다.
 */
export function StartingScreen() {
  const colors = useColors();
  return (
    <View
      testID="auth-starting"
      style={{ flex: 1, backgroundColor: colors.canvas }}
    />
  );
}
