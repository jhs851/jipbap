import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SecondaryButton } from "./secondary-button";
import { SfSymbol } from "./sf-symbol";

type LoadErrorProps = {
  onRetry: () => void;
  retrying: boolean;
};

/**
 * 화면을 불러오지 못했을 때의 오류 화면 (docs/design-v2.md 1.11). 네 화면이 같은 문구를 쓴다 (v1 그대로).
 * 원인을 하나로 못 박지 않는다. 내비게이션 막대 아래 32에서 시작한다.
 */
export function LoadError({ onRetry, retrying }: LoadErrorProps) {
  const colors = useColors();
  return (
    <View style={styles.container} testID="load-error">
      <SfSymbol
        name="exclamationmark.triangle"
        size={size.iconState}
        color={colors.danger}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        화면을 불러오지 못했습니다
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        잠시 뒤 다시 시도해 주세요. 여러 번 해도 같으면 인터넷 연결을 확인하고,
        그래도 안 되면 Supabase 대시보드에서 프로젝트가 멈춰 있지 않은지 확인해
        주세요.
      </Text>
      <View style={styles.button}>
        <SecondaryButton
          label="다시 시도"
          busyLabel="불러오는 중…"
          busy={retrying}
          onPress={onRetry}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xl,
    gap: space.xs,
  },
  title: { ...font.title2, textAlign: "center" },
  body: { ...font.body, textAlign: "center" },
  button: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
