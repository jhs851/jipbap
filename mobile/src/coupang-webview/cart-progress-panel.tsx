import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  duration,
  font,
  fontScale,
  fontWeight,
  radius,
  ratio,
  size,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { NoticeLine } from "../ui/notice-line";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { CartRunBottomPanel } from "./cart-run-bottom-panel";
import type { CartRunItem } from "./cart-run-model";
import { CART_RUN_TEXT, progressLineOf } from "./cart-run-text";

type CartProgressPanelProps = {
  /** 몇 번째 (1부터) */
  ordinal: number;
  total: number;
  item: CartRunItem;
  stopping: boolean;
  onStop: () => void;
};

/**
 * ③ 담는 동안의 아래 판 (design-v3 54.7, 55.14-3에서 줄임): 한 줄 `담는 중 k / n · {목살} · {3개}`(끝 줄임, VoiceOver는 전체) · 멈추기,
 * 진행 막대, 알림 줄. 안쪽 위아래 12.
 * 품목이 바뀔 때마다 "{k} / {n}, {목살}"을 한 번 읽는다(54.11). 진행 막대 폭만 200ms로 움직인다(동작 줄이기면 바로).
 * 글자 배율 1.5 이상이면 멈추기를 아래로 쌓고, 판이 창 높이의 50%를 넘으면 판 안에서 스크롤한다(54.12).
 */
export function CartProgressPanel({
  ordinal,
  total,
  item,
  stopping,
  onStop,
}: CartProgressPanelProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const { height, fontScale: scale } = useWindowDimensions();
  const stacked = scale >= fontScale.stackAt;
  const progress = useRef(new Animated.Value(ordinal / total)).current;
  const count = CART_RUN_TEXT.progressCount(ordinal, total);
  const itemLine = progressLineOf(item);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(
      `${ordinal} / ${total}, ${item.name}`,
    );
    Animated.timing(progress, {
      toValue: ordinal / total,
      duration: reduceMotion ? 0 : duration.fold,
      useNativeDriver: false,
    }).start();
  }, [ordinal, total, item.name, progress, reduceMotion]);

  return (
    <CartRunBottomPanel padding="bar">
      <ScrollView
        style={{ maxHeight: height * ratio.cartProgressMax }}
        bounces={false}
      >
        <View style={[styles.first, stacked && styles.firstStacked]}>
          <Text
            numberOfLines={1}
            accessibilityLabel={`${count} · ${itemLine}`}
            style={[styles.line, { color: colors.inkMuted }]}
          >
            <Text style={[styles.count, { color: colors.ink }]}>{count}</Text>
            {` · ${itemLine}`}
          </Text>
          <FadePressable
            accessibilityRole="button"
            accessibilityLabel={
              stopping ? CART_RUN_TEXT.stopping : CART_RUN_TEXT.stop
            }
            accessibilityState={{ busy: stopping, disabled: stopping }}
            disabled={stopping}
            onPress={onStop}
            style={[styles.stop, { backgroundColor: colors.surfaceMuted }]}
          >
            <Text
              style={[
                styles.stopLabel,
                { color: stopping ? colors.inkDisabled : colors.danger },
              ]}
            >
              {stopping ? CART_RUN_TEXT.stopping : CART_RUN_TEXT.stop}
            </Text>
          </FadePressable>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: ordinal }}
          style={[styles.track, { backgroundColor: colors.surfaceMuted }]}
        >
          <Animated.View
            style={[
              styles.fill,
              {
                backgroundColor: colors.accent,
                width: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0%", "100%"],
                }),
              },
            ]}
          />
        </View>
        <View style={styles.notice}>
          <NoticeLine kind="notice" text={CART_RUN_TEXT.progressNotice} />
        </View>
      </ScrollView>
    </CartRunBottomPanel>
  );
}

const styles = StyleSheet.create({
  first: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  firstStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  line: { ...font.subheadline, flexShrink: 1 },
  count: { fontWeight: fontWeight.semibold, fontVariant: ["tabular-nums"] },
  stop: {
    minHeight: size.hit,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  stopLabel: { ...font.subheadline, fontWeight: fontWeight.semibold },
  track: {
    height: space.xxs,
    borderRadius: space.xxs / 2,
    overflow: "hidden",
    marginTop: space.xs,
  },
  fill: { height: "100%" },
  notice: { marginTop: space.xs },
});
