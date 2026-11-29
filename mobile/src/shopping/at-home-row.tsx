import type { Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CircleCheck } from "../ui/circle-check";
import { NoticeLine } from "../ui/notice-line";
import { formatPurchase } from "./shopping-format";
import { FIRST_LINE_MIN_HEIGHT, NAME_INDENT } from "./shopping-sizes";

type AtHomeRowProps = {
  item: ShoppingItemView;
  readOnly: boolean;
  onUncheck: () => void;
  notice: string | null;
  checkRef: Ref<HostInstance>;
};

/**
 * 집에 있음 묶음의 칸 (docs/design-v2.md 3.5): 체크된 동그라미 + 12 + 이름(body inkMuted) + 오른쪽 끝 살 양 또는 재고 확인.
 * 쿠팡 버튼·화살표·취소선 없음. 체크와 살 양은 첫 줄 자리에 남는다.
 */
export function AtHomeRow({
  item,
  readOnly,
  onUncheck,
  notice,
  checkRef,
}: AtHomeRowProps) {
  const colors = useColors();
  const amount =
    item.kind === "quantity"
      ? formatPurchase(item.purchase, item.unit)
      : "재고 확인";
  return (
    <View style={styles.row} testID={`at-home-${item.ingredientId}`}>
      <View style={styles.line}>
        <CircleCheck
          ref={checkRef}
          label={`${item.name} 집에 있음`}
          checked
          disabled={readOnly}
          onPress={onUncheck}
        />
        <Text style={[styles.name, { color: colors.inkMuted }]}>
          {item.name}
        </Text>
        <Text style={[styles.amount, { color: colors.inkMuted }]}>
          {amount}
        </Text>
      </View>
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={notice} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    // 위 12 + 첫 줄 32 + 아래 12 (3.5: 56)
    minHeight: space.sm * 2 + FIRST_LINE_MIN_HEIGHT,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    justifyContent: "center",
  },
  line: { flexDirection: "row", alignItems: "center" },
  name: { ...font.body, flex: 1, marginLeft: space.sm },
  amount: { ...font.body, fontVariant: ["tabular-nums"], marginLeft: space.xs },
  notice: { marginTop: space.xxs, marginLeft: NAME_INDENT },
});
