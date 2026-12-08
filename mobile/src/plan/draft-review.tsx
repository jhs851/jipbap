import { Fragment } from "react";
import {
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { DayView } from "../../../domain/week-plan-view.ts";
import { duration, font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { DraftReviewRow } from "./draft-review-row";

type DraftReviewProps = {
  days: readonly DayView[];
  expanded: boolean;
  onToggle: () => void;
  onPickDay: (date: string) => void;
};

/**
 * 초안 훑어보기 (docs/design-v2.md 2.4). 초안인 이번·미래 주에만 보인다 (부르는 쪽이 판단).
 * 머리 칸 전체가 접기·펼치기 단추. 높이가 바뀌는 움직임은 200ms이고 "동작 줄이기"면 바로 바뀐다.
 */
export function DraftReview({
  days,
  expanded,
  onToggle,
  onPickDay,
}: DraftReviewProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();

  function toggle() {
    if (!reduceMotion) {
      LayoutAnimation.configureNext(
        LayoutAnimation.create(
          duration.fold,
          LayoutAnimation.Types.easeInEaseOut,
          LayoutAnimation.Properties.opacity,
        ),
      );
    }
    onToggle();
  }

  return (
    <View
      style={[styles.group, { backgroundColor: colors.surface }]}
      testID="draft-review"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="초안 훑어보기"
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={({ pressed }) => [
          styles.header,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.title, { color: colors.ink }]}
        >
          초안 훑어보기
        </Text>
        <SfSymbol
          name={expanded ? "chevron.up" : "chevron.down"}
          size={size.iconSmall}
          color={colors.inkMuted}
        />
      </Pressable>
      {expanded &&
        days.map((day) => (
          <Fragment key={day.date}>
            <View
              style={[styles.separator, { backgroundColor: colors.line }]}
            />
            <DraftReviewRow day={day} onPress={() => onPickDay(day.date)} />
          </Fragment>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginHorizontal: space.md,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  header: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  title: { ...font.headline },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
});
