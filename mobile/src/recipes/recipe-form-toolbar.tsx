import { Stack } from "expo-router";
import { ActivityIndicator } from "react-native";
import { fontWeight } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type RecipeFormToolbarProps = {
  saving: boolean;
  /** 처리 중 표시의 VoiceOver 이름. 기본 "저장 중" (싫어하는 재료 검사 중이면 "싫어하는 재료 확인하는 중", design-v3 43.2) */
  busyLabel?: string;
  disabled: boolean;
  onSave: () => void;
};

/**
 * 레시피 폼의 막대 단추 (docs/design-v2.md 4.3, 4.6): 오른쪽 위 막대 단추 저장(세미볼드, 1.7 "막대 단추"라 강조 모양이 아니다). 저장 중이면 처리 중 표시 (VoiceOver "저장 중").
 */
export function RecipeFormToolbar({
  saving,
  busyLabel = "저장 중",
  disabled,
  onSave,
}: RecipeFormToolbarProps) {
  const colors = useColors();
  return (
    <Stack.Toolbar placement="right" tintColor={colors.accent}>
      {saving ? (
        <Stack.Toolbar.View>
          <ActivityIndicator
            accessibilityLabel={busyLabel}
            color={colors.inkMuted}
          />
        </Stack.Toolbar.View>
      ) : (
        <Stack.Toolbar.Button
          variant="plain"
          tintColor={colors.accent}
          style={{ fontWeight: fontWeight.semibold }}
          disabled={disabled}
          onPress={onSave}
        >
          저장
        </Stack.Toolbar.Button>
      )}
    </Stack.Toolbar>
  );
}
