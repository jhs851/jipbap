import * as AppleAuthentication from "expo-apple-authentication";
import { StyleSheet, useColorScheme, View } from "react-native";
import { radius } from "../theme/tokens";

type AppleSignInButtonProps = {
  /** 로그인 단추 셋이 맞추는 높이 (31.3: 셋 중 가장 높아야 하는 단추의 높이. Apple 글자 크기는 시스템이 높이로 정한다) */
  height: number;
  disabled: boolean;
  onPress: () => void;
};

/**
 * Apple로 계속하기 (design-v3 31.3): 시스템 단추 `CONTINUE`. 글자·로고는 시스템이 그리고 기기 언어를 따른다.
 * 밝은 화면 검정, 어두운 화면 흰색. 모서리는 다른 단추와 같은 radius.control.
 * 시스템 단추라 처리 중 모양이 없다. 누를 수 없을 때는 누름만 막는다 (로그인 첫 화면이 진행 알림 줄을 띄운다).
 */
export function AppleSignInButton({
  height,
  disabled,
  onPress,
}: AppleSignInButtonProps) {
  const dark = useColorScheme() === "dark";
  return (
    <View
      pointerEvents={disabled ? "none" : "auto"}
      accessibilityState={{ disabled }}
    >
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={
          dark
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={radius.control}
        style={[styles.button, { height }]}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: "stretch" },
});
