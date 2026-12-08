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

/** 삭제 칸의 처리 단계: 조합 수를 묻는 중(확인 창 앞), 삭제하는 중 */
export type RecipeDeleteBusy = "checking" | "deleting";

type RecipeDeleteGroupProps = {
  recipeName: string;
  busy: RecipeDeleteBusy | null;
  /** 저장·비활성화 중이라 누를 수 없음 */
  disabled: boolean;
  failure: string | null;
  onDelete: () => void;
};

const FOOTER =
  "삭제하면 레시피 목록에서 빠져 휴지통으로 갑니다. 이미 식단에 들어간 끼니는 그대로 남고, 휴지통에서 되살릴 수 있습니다. 잠시 쉬게 하려면 위의 비활성화를 쓰세요.";

const BUSY_LABEL: Record<RecipeDeleteBusy, string> = {
  checking: "확인하는 중…",
  deleting: "삭제하는 중…",
};

/**
 * 수정 폼 맨 아래의 삭제 묶음 (design-v3 36.1). 칸 전체가 단추: `trash` + 삭제 (danger).
 * 누르면 조합 수를 물은 뒤 확인 창을 띄운다(부르는 쪽). 실패 문구는 단추 칸 아래 알림 줄 (36.3).
 */
export function RecipeDeleteGroup({
  recipeName,
  busy,
  disabled,
  failure,
  onDelete,
}: RecipeDeleteGroupProps) {
  const colors = useColors();
  const blocked = disabled || busy !== null;
  const tint = disabled ? colors.inkDisabled : colors.danger;
  return (
    <FormGroup footer={FOOTER}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          busy === null ? `${recipeName} 삭제` : BUSY_LABEL[busy]
        }
        accessibilityHint="두 번 탭하면 휴지통으로 옮길지 묻습니다"
        accessibilityState={{ disabled: blocked, busy: busy !== null }}
        disabled={blocked}
        onPress={onDelete}
        testID="recipe-delete"
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        {busy === null ? (
          <SfSymbol name="trash" textStyle="body" color={tint} />
        ) : (
          <ActivityIndicator size="small" color={colors.inkMuted} />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.text, { color: tint }]}
        >
          {busy === null ? "삭제" : BUSY_LABEL[busy]}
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
