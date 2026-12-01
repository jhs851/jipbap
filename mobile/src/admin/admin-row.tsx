import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import type { MeView } from "../../../domain/api-responses.ts";
import { useAuth } from "../auth/auth-context";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { ADMIN_TITLE } from "./admin-messages";

/** pendingApplicants(B3-12)는 v3/after-b의 MeView에 있다. merge 뒤 지운다 */
type MeWithPending = MeView & { pendingApplicants?: number };

/**
 * 설정 "계정" 묶음의 둘째 칸 사용자 관리 (design-v3 32.1). 심바 계정(role admin)에만 있다.
 * 대기 신청이 있으면 **신청 {n}** + 화살표, 0이면 화살표만. 숫자는 마지막으로 읽은 /api/me의 pendingApplicants.
 */
export function AdminRow() {
  const colors = useColors();
  const { session } = useAuth();
  const me =
    session.kind === "signed-in" ? (session.me as MeWithPending | null) : null;
  if (me?.role !== "admin") return null;
  const pending = me.pendingApplicants ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        pending > 0 ? `${ADMIN_TITLE}, 기다리는 신청 ${pending}건` : ADMIN_TITLE
      }
      onPress={() => router.push("/settings/admin")}
      testID="settings-admin-row"
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text style={[styles.label, { color: colors.ink }]}>{ADMIN_TITLE}</Text>
      {pending > 0 && (
        <Text style={[styles.value, { color: colors.inkMuted }]}>
          {`신청 ${pending}`}
        </Text>
      )}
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
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
  value: { ...font.body, fontVariant: ["tabular-nums"] },
});
