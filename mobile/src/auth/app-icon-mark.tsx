import { Image, StyleSheet, useColorScheme } from "react-native";
import { radius, size } from "../theme/tokens";

const ICONS = {
  light: require("../../assets/images/ios-light.png"),
  dark: require("../../assets/images/ios-dark.png"),
};

/**
 * 로그인 첫 화면 맨 위의 앱 아이콘 그림 (design-v3 31.3·31.11): 64 × 64, 모서리 14 연속 곡선.
 * 밝은 화면 ios-light, 어두운 화면 ios-dark. 글자 배율을 곱하지 않고 VoiceOver에서 숨긴다.
 */
export function AppIconMark() {
  const scheme = useColorScheme();
  return (
    <Image
      source={scheme === "dark" ? ICONS.dark : ICONS.light}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={styles.icon}
    />
  );
}

const styles = StyleSheet.create({
  icon: {
    width: size.appIcon,
    height: size.appIcon,
    borderRadius: radius.appIcon,
    borderCurve: "continuous",
  },
});
