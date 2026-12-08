import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { useAuth } from "../auth/auth-context";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { SfSymbol } from "../ui/sf-symbol";
import {
  EXTENSION_GROUP_FOOTER,
  EXTENSION_GROUP_HEADER,
  EXTENSION_ROW,
} from "./pairing-messages";

/**
 * 설정의 **쿠팡 PC 확장** 묶음 (design-v3 35.1, v2 5.1 7-0번). 승인됐고 자동 담기가 켜진 계정에만 있다
 * (다른 계정에는 머리말까지 없다). 칸 **확장 연결** → 35.2로 밀어 들어간다.
 */
export function ExtensionGroup() {
  const colors = useColors();
  const { session } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  if (me?.status !== "approved" || !me.autoCartEnabled) return null;
  return (
    <FormGroup header={EXTENSION_GROUP_HEADER} footer={EXTENSION_GROUP_FOOTER}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={EXTENSION_ROW}
        onPress={() => router.push("/settings/extension-pairing")}
        testID="settings-extension-row"
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.ink }]}
        >
          {EXTENSION_ROW}
        </Text>
        <SfSymbol
          name="chevron.right"
          size={size.iconSmall}
          color={colors.inkMuted}
        />
      </Pressable>
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
});
