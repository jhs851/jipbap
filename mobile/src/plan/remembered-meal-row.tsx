import type { Ref } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { RememberedMeal } from "../../../domain/remembered-meal.ts";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { TextButton } from "../ui/text-button";
import { formatDayForReader, SLOT_LABELS } from "./plan-format";
import {
  FORGET,
  FORGETTING,
  KIND_LABELS,
  rememberedMealLabel,
} from "./remembered-messages";

type RememberedMealRowProps = {
  meal: RememberedMeal;
  /** 이 칸을 지우는 중 */
  forgetting: boolean;
  /** 다른 지우기·식단 저장이 진행 중 (한 번에 하나, 17.3) */
  disabled: boolean;
  /** 이 칸 아래 실패·거절 알림 줄 (17.3) */
  failure: string | null;
  onForget: () => void;
  /** 지운 뒤 VoiceOver 포커스를 받을 칸 이름 (17.3) */
  rowRef: Ref<HostInstance>;
};

/**
 * 기억해 둔 일정 한 칸 (docs/design-v2.md 17.1): 왼쪽 `수 12.9 저녁`(body ink), 8 띄워 `외식`·`스킵`(body inkMuted),
 * 오른쪽 끝 글자 버튼 **지우기**(body accent, 폭은 "지우는 중…"). 최소 높이 44, 좌우 16.
 * 글자 배율 1.5 이상이면 **지우기**가 아래 줄로 온다 (17.4).
 */
export function RememberedMealRow({
  meal,
  forgetting,
  disabled,
  failure,
  onForget,
  rowRef,
}: RememberedMealRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const label = rememberedMealLabel(meal.date, meal.slot);
  return (
    <View testID="remembered-meal">
      <View style={[styles.row, stacked && styles.stacked]}>
        <View
          ref={rowRef}
          style={[styles.text, !stacked && styles.textInRow]}
          accessible
          accessibilityLabel={`${formatDayForReader(meal.date)} ${SLOT_LABELS[meal.slot]}, ${KIND_LABELS[meal.kind]}`}
        >
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.body, { color: colors.ink }]}
          >
            {label}
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.body, { color: colors.inkMuted }]}
          >
            {KIND_LABELS[meal.kind]}
          </Text>
        </View>
        <TextButton
          label={forgetting ? FORGETTING : FORGET}
          textStyle="body"
          semibold={false}
          widthOf={FORGETTING}
          accessibilityLabel={`${label} 기억 지우기`}
          disabled={disabled}
          onPress={onForget}
        />
      </View>
      {failure !== null && (
        <View style={styles.failure}>
          <NoticeLine kind="failure" text={failure} />
        </View>
      )}
    </View>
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
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 0,
  },
  text: { flexDirection: "row", flexWrap: "wrap", columnGap: space.xs },
  textInRow: { flex: 1 },
  body: { ...font.body },
  failure: { paddingHorizontal: space.md, paddingBottom: space.xs },
});
