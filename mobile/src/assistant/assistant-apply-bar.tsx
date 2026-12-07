import { StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import {
  AssistantApplyControls,
  type AssistantApplyControlsProps,
} from "./assistant-apply-controls";

/**
 * 적용 막대 (docs/design-v2.md 16.7, 16.8): 한 문장 일의 시트 아래(안전 영역 위)에 붙어 늘 보인다. 위 구분선 line, 위 안쪽 8.
 * 안 내용은 assistant-apply-controls.
 */
export function AssistantApplyBar(
  props: Omit<AssistantApplyControlsProps, "conversation">,
) {
  const colors = useColors();
  return (
    <View
      style={[styles.bar, { borderTopColor: colors.line }]}
      testID="assistant-apply-bar"
    >
      <AssistantApplyControls {...props} conversation={null} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
});
