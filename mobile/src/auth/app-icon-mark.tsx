import { Image, useColorScheme } from "react-native";
import { ratio } from "../theme/tokens";

const ICONS = {
  light: require("../../assets/images/ios-light.png"),
  dark: require("../../assets/images/ios-dark.png"),
};

type AppIconMarkProps = {
  /** 한 변 길이. 크기 규칙은 app-icon-size (design-v3 31.3) */
  size: number;
};

/**
 * 로그인 첫 화면 머리의 앱 아이콘 그림 (design-v3 31.3·31.11): 모서리 = 크기 × 0.2237, 연속 곡선.
 * 밝은 화면 ios-light, 어두운 화면 ios-dark. 글자 배율을 곱하지 않고 VoiceOver에서 숨긴다.
 */
export function AppIconMark({ size }: AppIconMarkProps) {
  const scheme = useColorScheme();
  return (
    <Image
      testID="app-icon-mark"
      source={scheme === "dark" ? ICONS.dark : ICONS.light}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: size * ratio.appIconCorner,
        borderCurve: "continuous",
      }}
    />
  );
}
