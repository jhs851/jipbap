import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font, haptic, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import {
  BEFORE_START_FAILURE,
  type BeforeStartFailure,
  CART_RUN_TEXT,
} from "./cart-run-text";

type CartBeforeFailureProps = {
  failure: BeforeStartFailure;
  /** 닫기(모달 닫음) 또는 돌아가기(① 확인으로, 개수 그대로) — 머리 xmark도 같다 */
  onAction: (action: "close" | "back") => void;
};

/**
 * 담기 전 실패 (design-v3 54.9): 첫 품목도 시작하기 전 — 웹뷰 자리에 v2 1.11 오류 화면 모양. 진동 error 한 번.
 */
export function CartBeforeFailure({
  failure,
  onAction,
}: CartBeforeFailureProps) {
  const colors = useColors();
  const copy = BEFORE_START_FAILURE[failure];

  useEffect(() => {
    void haptic.error();
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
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
        <SecondaryButton
          label={
            copy.action === "close" ? CART_RUN_TEXT.close : CART_RUN_TEXT.back
          }
          onPress={() => onAction(copy.action)}
        />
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
