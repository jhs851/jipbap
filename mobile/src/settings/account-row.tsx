import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { useAuth } from "../auth/auth-context";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

/**
 * 설정 "계정" 묶음의 칸 내 계정 (design-v3 34.1): 왼쪽 내 계정, 오른쪽 이름(inkMuted) + chevron.right. 누르면 34.2로 밀어 들어간다.
 * 이름은 마지막으로 읽은 /api/me의 name. 없으면 값 없이 화살표만.
 */
export function AccountRow() {
  const colors = useColors();
  const { session } = useAuth();
  const name = session.kind === "signed-in" ? (session.me?.name ?? "") : "";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name === "" ? "내 계정" : `내 계정, ${name}`}
      onPress={() => router.push("/settings/account")}
      testID="settings-account-row"
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text style={[styles.label, { color: colors.ink }]}>내 계정</Text>
      <Text style={[styles.value, { color: colors.inkMuted }]}>{name}</Text>
      <SfSymbol
        name="chevron.right"
        size={size.iconSmall}
        color={colors.inkMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
  value: { ...font.body, flexShrink: 1, textAlign: "right" },
});
