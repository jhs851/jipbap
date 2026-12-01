import {
  Image,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { borderWidth, brand, font, radius, size, space } from "../theme/tokens";
import { FadePressable } from "../ui/fade-pressable";

const LOGO = {
  light: require("../../assets/images/google-g-light.png"),
  dark: require("../../assets/images/google-g-dark.png"),
} as const;

type GoogleSignInButtonProps = {
  /** 이메일로 로그인 단추의 높이 (31.3: 셋의 높이를 맞춘다) */
  height: number;
  disabled: boolean;
  onPress: () => void;
};

/**
 * Google로 계속하기 (design-v3 31.3): 라이브러리 단추를 쓰지 않고 앱이 그린다.
 * 가운데에 공식 "G" 로고(20, 글자 배율을 곱함) + 12 + 글자(headline). 바탕·테두리·글자는 브랜드 토큰(31.11), 테두리 1 안쪽.
 * 글자가 한 줄에 안 들어가면 줄을 바꾸고 로고는 첫 줄 앞에 남는다 (31.12).
 * 누를 수 없을 때도 브랜드 색은 바꾸지 않는다(로고·색 변경 금지). 누름만 막는다.
 */
export function GoogleSignInButton({
  height,
  disabled,
  onPress,
}: GoogleSignInButtonProps) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = brand.google[scheme];
  const scale = useWindowDimensions().fontScale;
  const logo = size.googleLogo * scale;
  const firstLine = font.headline.lineHeight * scale;
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel="Google로 계속하기"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          minHeight: height,
          backgroundColor: colors.fill,
          borderColor: colors.stroke,
        },
      ]}
    >
      <View style={styles.row}>
        <Image
          source={LOGO[scheme]}
          style={{
            width: logo,
            height: logo,
            marginTop: Math.max(0, (firstLine - logo) / 2),
          }}
        />
        <Text style={[styles.label, { color: colors.ink }]}>
          Google로 계속하기
        </Text>
      </View>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    borderRadius: radius.control,
    borderWidth: borderWidth.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  label: { ...font.headline, flexShrink: 1 },
});
