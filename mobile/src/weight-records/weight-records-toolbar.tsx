import { router, Stack } from "expo-router";
import { useColors } from "../theme/use-colors";
import { ADD_WEIGHT_BUTTON } from "./weight-record-messages";
import { addWeightHref } from "./weight-record-paths";

/** 몸무게 기록 화면 막대 오른쪽 `plus` (design-v3 49.2): VoiceOver "몸무게 넣기", 누르면 넣기 화면(날짜 오늘) */
export function WeightRecordsToolbar() {
  const colors = useColors();
  return (
    <Stack.Toolbar placement="right" tintColor={colors.accent}>
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel={ADD_WEIGHT_BUTTON}
        tintColor={colors.accent}
        onPress={() => router.push(addWeightHref())}
      >
        {ADD_WEIGHT_BUTTON}
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}
