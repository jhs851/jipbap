import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { SfSymbol } from "../ui/sf-symbol";
import {
  DELETE_FOOTER,
  DELETE_FOOTER_FIXED,
  DELETE_LABEL,
} from "./ingredient-messages";

type IngredientDeleteGroupProps = {
  /** 아직 읽지 않았으면 null (누를 수 없음, 58.3-5) */
  name: string | null;
  isFixedStaple: boolean;
  /** 처리 중 글자 (`확인하는 중…` / `지우는 중…`) */
  busyLabel: string | null;
  disabled: boolean;
  failure: string | null;
  onDelete: () => void;
};

/**
 * 재료 화면 맨 아래 재료 지우기 묶음 (design-v3 58.3-4): `trash` + **재료 지우기** (danger), 칸 전체가 단추.
 * 꼬리말, 미리 보기 실패·지우기 실패는 칸 아래 같은 묶음 안 알림 줄 (58.5).
 */
export function IngredientDeleteGroup({
  name,
  isFixedStaple,
  busyLabel,
  disabled,
  failure,
  onDelete,
}: IngredientDeleteGroupProps) {
  const colors = useColors();
  const blocked = disabled || name === null || busyLabel !== null;
  const tint = disabled || name === null ? colors.inkDisabled : colors.danger;
  return (
    <FormGroup
      footer={
        isFixedStaple ? `${DELETE_FOOTER}${DELETE_FOOTER_FIXED}` : DELETE_FOOTER
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          busyLabel ?? (name === null ? DELETE_LABEL : `${name} 지우기`)
        }
        accessibilityHint="두 번 탭하면 바뀌는 것을 보여 줍니다"
        accessibilityState={{ disabled: blocked, busy: busyLabel !== null }}
        disabled={blocked}
        onPress={onDelete}
        testID="ingredient-delete"
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        {busyLabel === null ? (
          <SfSymbol name="trash" textStyle="body" color={tint} />
        ) : (
          <ActivityIndicator size="small" color={colors.inkMuted} />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.text,
            { color: busyLabel === null ? tint : colors.inkMuted },
          ]}
        >
          {busyLabel ?? DELETE_LABEL}
        </Text>
      </Pressable>
      {failure === null ? null : (
        <View key="failure" style={styles.failure}>
          <NoticeLine kind="failure" text={failure} />
        </View>
      )}
    </FormGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  text: { ...font.body, flexShrink: 1 },
  failure: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
