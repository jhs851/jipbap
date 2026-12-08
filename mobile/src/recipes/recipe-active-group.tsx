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

type RecipeActiveGroupProps = {
  isActive: boolean;
  busy: boolean;
  disabled: boolean;
  failure: string | null;
  onToggle: () => void;
};

const AFTER = "위에서 고친 내용은 저장을 눌러야 반영됩니다.";

/**
 * 식단에 쓰기 묶음 (docs/design-v2.md 4.7, 수정 폼에만): 비활성화 / 다시 활성화. 누르면 확인 없이 바로 저장한다.
 * 이 단추는 폼의 다른 입력을 저장하지 않는다 (꼬리말이 알린다).
 */
export function RecipeActiveGroup({
  isActive,
  busy,
  disabled,
  failure,
  onToggle,
}: RecipeActiveGroupProps) {
  const colors = useColors();
  const label = isActive ? "비활성화" : "다시 활성화";
  const footer = isActive
    ? `지금은 활성입니다. 비활성화하면 새로 짜기와 교체 후보에 나오지 않습니다. 이미 저장된 식단에는 그대로 남습니다.\n${AFTER}`
    : `지금은 비활성입니다. 새로 짜기와 교체 후보에 나오지 않습니다. 다시 활성화하면 다시 나옵니다.\n${AFTER}`;
  return (
    <FormGroup header="식단에 쓰기" footer={footer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={busy ? "바꾸는 중…" : label}
        accessibilityState={{ disabled: disabled || busy, busy }}
        disabled={disabled || busy}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        {busy && <ActivityIndicator size="small" color={colors.inkMuted} />}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.text,
            { color: disabled ? colors.inkDisabled : colors.accent },
          ]}
        >
          {busy ? "바꾸는 중…" : label}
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
  text: { ...font.body },
  failure: { paddingHorizontal: space.md, paddingVertical: space.xs },
});
