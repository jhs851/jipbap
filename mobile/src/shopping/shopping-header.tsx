import { StyleSheet, Text, View } from "react-native";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { formatWeekLabel, formatWeekRange } from "../plan/plan-format";
import { font, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type ShoppingHeaderProps = {
  view: ShoppingListView;
  /** 목록이 있을 때만: 살 것, 재고 확인, 집에 있음 */
  counts: { buy: number; stock: number; home: number } | null;
};

/**
 * 장보기 머리말 (docs/design-v2.md 3.2, 3.6, 3.7): 어느 주인지 / 개수 / 도움말. 왼쪽 정렬, 좌우 16, 줄 사이 4.
 */
export function ShoppingHeader({ view, counts }: ShoppingHeaderProps) {
  const colors = useColors();
  const past = view.period === "past";
  const parts = [
    formatWeekLabel(view.weeksFromToday),
    formatWeekRange(view.weekStart, view.today),
  ];
  if (view.list !== null) parts.push("확정됨");
  if (past) parts.push("보기 전용");
  const weekLine = parts.join(" · ");

  return (
    <View style={styles.header}>
      <View
        style={styles.weekLine}
        accessible
        accessibilityLabel={parts.join(", ")}
      >
        {past && (
          <SfSymbol
            name="lock.fill"
            textStyle="subheadline"
            color={colors.inkMuted}
          />
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.week, { color: colors.inkMuted }]}
        >
          {weekLine}
        </Text>
      </View>
      {counts !== null && (
        <>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.counts, { color: colors.ink }]}
          >
            {`살 것 ${counts.buy} · 재고 확인 ${counts.stock} · 집에 있음 ${counts.home}`}
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.help, { color: colors.inkMuted }]}
          >
            {past
              ? "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다."
              : "집에 있는 품목은 체크하면 살 목록에서 빠집니다."}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.md, gap: space.xxs },
  weekLine: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  week: { ...font.subheadline, flexShrink: 1, fontVariant: ["tabular-nums"] },
  counts: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    fontVariant: ["tabular-nums"],
  },
  help: { ...font.footnote },
});
