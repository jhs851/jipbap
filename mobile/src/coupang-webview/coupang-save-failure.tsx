import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import type { SaveFailure } from "./use-coupang-save";

type CoupangSaveFailureProps = {
  failure: SaveFailure;
  /** 열리지 않음: 모달 닫기. 인터넷 없음: 마지막 주소로 다시 열기 (55.6) */
  onAction: () => void;
};

/**
 * 저장 화면의 웹뷰 자리 오류 (design-v3 55.6): 54.9 담기 전 실패와 같은 모양(v2 1.11 오류 화면). 진동은 부른 쪽이 한 번.
 */
export function CoupangSaveFailure({
  failure,
  onAction,
}: CoupangSaveFailureProps) {
  const colors = useColors();
  const copy =
    failure === "offline"
      ? COUPANG_SAVE_TEXT.offline
      : COUPANG_SAVE_TEXT.webviewFailed;
  return (
    <View
      testID="coupang-save-failure"
      style={[styles.screen, { backgroundColor: colors.canvas }]}
    >
      <SfSymbol
        name="exclamationmark.triangle"
        size={size.iconState}
        color={colors.danger}
      />
      <Text
        accessibilityRole="header"
        lineBreakStrategyIOS="hangul-word"
        style={[styles.title, { color: colors.ink }]}
      >
        {copy.title}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        {copy.body}
      </Text>
      <View style={styles.action}>
        <SecondaryButton label={copy.action} onPress={onAction} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: space.xl,
    paddingHorizontal: space.md,
  },
  title: { ...font.title2, marginTop: space.xs, textAlign: "center" },
  body: { ...font.body, marginTop: space.xs, textAlign: "center" },
  action: { marginTop: space.lg, alignSelf: "stretch" },
});
