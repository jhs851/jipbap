import { StyleSheet, Text, View } from "react-native";
import type { AllCartEntry } from "../coupang-webview/all-cart-entry";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";
import { ALL_CART } from "./all-cart-messages";

type AllCartButtonProps = {
  entry: Exclude<AllCartEntry, { kind: "none" }>;
  busy: boolean;
  onPress: () => void;
};

/**
 * 장보기의 "모두 담기" 단추와 그 아래 한 줄 (design-v3 54.2). 주 버튼, 아이콘 없음.
 * 동의 전에는 수 없이 늘 누를 수 있고, 켜졌으면 대상 수를 붙이며 0이면 누를 수 없고 이유를 한 줄로 보인다.
 */
export function AllCartButton({ entry, busy, onPress }: AllCartButtonProps) {
  const colors = useColors();
  const label =
    entry.kind === "consent"
      ? ALL_CART.label
      : ALL_CART.labelWithCount(entry.targets.length);
  const hint =
    entry.kind === "consent"
      ? ALL_CART.consentHint
      : entry.empty === null
        ? null
        : ALL_CART.empty[entry.empty];
  return (
    <View style={styles.wrap}>
      <PrimaryButton
        label={label}
        busy={busy}
        busyLabel={ALL_CART.loading}
        disabled={entry.kind === "on" && entry.targets.length === 0}
        onPress={onPress}
      />
      {hint !== null && (
        <Text
          testID="all-cart-hint"
          lineBreakStrategyIOS="hangul-word"
          style={[styles.hint, { color: colors.inkMuted }]}
        >
          {hint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, gap: space.xxs },
  hint: { ...font.footnote },
});
