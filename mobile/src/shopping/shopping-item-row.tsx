import type { Ref } from "react";
import {
  type HostInstance,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { COUPANG_SAVE_TEXT } from "../coupang-webview/coupang-save-text";
import { forReader } from "../plan/plan-format";
import { duration, font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CircleCheck } from "../ui/circle-check";
import { NoticeLine } from "../ui/notice-line";
import { OutlinePill } from "../ui/outline-pill";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import { useReduceMotion } from "../ui/use-reduce-motion";
import { CoupangButton } from "./coupang-button";
import { SavedProductExtras } from "./saved-product-extras";
import {
  blankAmountOf,
  formatPurchase,
  formatUsage,
  NO_AMOUNT_LINE,
  neededLineOf,
  savedProductHintOf,
  savedProductLineOf,
} from "./shopping-format";
import { FIRST_LINE_MIN_HEIGHT, NAME_INDENT } from "./shopping-sizes";

type ShoppingItemRowProps = {
  item: ShoppingItemView;
  expanded: boolean;
  onToggleExpanded: () => void;
  opened: boolean;
  /** 쿠팡 버튼: 저장한 상품이 있으면 그 상품, 없으면 검색 (22.3) */
  onOpenCoupang: () => void;
  /** 저장한 상품이 있는 품목의 "검색으로 찾기" (22.3) */
  onSearchCoupang: () => void;
  /**
   * 앱 안 쿠팡 화면에서 상품 저장·바꾸기 (design-v3 55.2). 자동 담기가 켜진 사람만 — 꺼진 사람은 null이고 글자 버튼이 없다
   */
  onSaveInApp: (() => void) | null;
  readOnly: boolean;
  onCheck: () => void;
  notice: string | null;
  /** 저장 화면에서 돌아온 완료 알림 (칸 안 맨 위, 55.5·55.7) */
  doneNotice: string | null;
  doneNoticeRef: Ref<HostInstance> | undefined;
  checkRef: Ref<HostInstance>;
};

/**
 * 살 목록의 품목 칸 (docs/design-v2.md 3.3): 체크 + 이름 + 살 양(또는 재고 확인) + 펼침 화살표,
 * 필요량 줄, 펼친 합산 내역, 쿠팡 버튼(폭 전체). 칸 안쪽 위아래 12·좌우 16.
 * PC 확장에서 상품을 저장한 품목은 버튼이 저장한 상품을 열고, 아래에 담을 수 안내와 "검색으로 찾기" (22.3).
 */
export function ShoppingItemRow({
  item,
  expanded,
  onToggleExpanded,
  opened,
  onOpenCoupang,
  onSearchCoupang,
  onSaveInApp,
  readOnly,
  onCheck,
  notice,
  doneNotice,
  doneNoticeRef,
  checkRef,
}: ShoppingItemRowProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const { fontScale: scale } = useWindowDimensions();
  const stacked = scale >= fontScale.stackAt;
  // 이름이 줄을 바꾸거나 살 양이 아래로 쌓여도 체크는 첫 줄 자리에 남는다 (3.3·3.5, qa BUG2-10):
  // 위에 맞추고 첫 줄 높이 안에서 가운데 (집에 있음 칸과 같은 방식)
  const lineHeight = font.headline.lineHeight * scale;
  const firstLineHeight = Math.max(FIRST_LINE_MIN_HEIGHT, lineHeight);
  const headInset = { paddingTop: (firstLineHeight - lineHeight) / 2 };
  const amount =
    item.kind === "quantity" ? formatPurchase(item.purchase, item.unit) : null;
  const needed =
    item.kind === "quantity"
      ? neededLineOf(item.neededAmount, item.purchase, item.unit)
      : null;
  const expandable = item.usages.length > 0;
  // 분량 빈 레시피 (design-v3 58.7-6): 모두 빔이면 "분량 없음" 줄 대신 이 줄
  const blank = blankAmountOf(item);
  const saved = item.coupangProduct !== null;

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
    onToggleExpanded();
  }

  // 분량 없는 살 것: 오른쪽은 비우고(펼침 화살표만) 둘째 줄에 "분량 없음" 글자 (design-v3 40.4)
  const noAmount = item.kind === "no_amount";
  const quantity = noAmount ? null : amount === null ? (
    <OutlinePill label="재고 확인" />
  ) : (
    <Text
      lineBreakStrategyIOS="hangul-word"
      style={[styles.amount, { color: colors.ink }]}
    >
      {amount}
    </Text>
  );
  const reader =
    blank !== null
      ? `${blank.all ? item.name : `${item.name} ${amount}`}, ${blank.lead}, ${blank.names}`
      : noAmount
        ? forReader(`${item.name}, ${NO_AMOUNT_LINE}`)
        : `${item.name} ${amount ?? "재고 확인"}`;

  const head = (
    <View style={[styles.head, stacked && styles.headStacked]}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.name, { color: colors.ink }]}
      >
        {item.name}
      </Text>
      <View style={[styles.headEnd, { minHeight: lineHeight }]}>
        {quantity}
        {expandable && (
          <SfSymbol
            name={expanded ? "chevron.up" : "chevron.down"}
            size={size.iconSmall}
            color={colors.inkMuted}
          />
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.row} testID={`shopping-item-${item.ingredientId}`}>
      {doneNotice !== null && (
        <View ref={doneNoticeRef} style={styles.doneNotice}>
          <NoticeLine kind="done" text={doneNotice} />
        </View>
      )}
      <View style={styles.firstLine}>
        <View style={[styles.checkSlot, { height: firstLineHeight }]}>
          <CircleCheck
            ref={checkRef}
            label={`${item.name} 집에 있음`}
            checked={false}
            disabled={readOnly}
            onPress={onCheck}
          />
        </View>
        {expandable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${reader}, 합산 내역`}
            accessibilityState={{ expanded }}
            onPress={toggle}
            style={[styles.headPress, headInset]}
          >
            {head}
          </Pressable>
        ) : (
          <View
            style={[styles.headPress, headInset]}
            accessible={noAmount}
            accessibilityLabel={noAmount ? reader : undefined}
          >
            {head}
          </View>
        )}
      </View>
      {noAmount && blank === null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.sub, styles.indent, { color: colors.inkMuted }]}
        >
          {NO_AMOUNT_LINE}
        </Text>
      )}
      {needed !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.sub, styles.indent, { color: colors.inkMuted }]}
        >
          {needed}
        </Text>
      )}
      {blank !== null && (
        <View style={[styles.notice, styles.indent]} testID="shopping-blank">
          <NoticeLine kind="notice" text={`${blank.lead}: ${blank.names}`} />
        </View>
      )}
      {expanded &&
        item.usages.map((usage) => (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key={`${usage.date}-${usage.slot}`}
            style={[styles.sub, styles.indent, { color: colors.inkMuted }]}
          >
            {formatUsage(usage, item.unit)}
          </Text>
        ))}
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={notice} />
        </View>
      )}
      <View style={styles.button}>
        <CoupangButton
          itemName={item.name}
          opened={opened}
          saved={saved}
          savedHint={savedProductHintOf(item)}
          onPress={onOpenCoupang}
        />
      </View>
      {saved && (
        <SavedProductExtras
          itemName={item.name}
          line={savedProductLineOf(item)}
          onSearch={onSearchCoupang}
          onChange={onSaveInApp}
        />
      )}
      {!saved && onSaveInApp !== null && (
        <View style={styles.saveInApp}>
          <TextButton
            label={COUPANG_SAVE_TEXT.entrySave}
            accessibilityLabel={`${item.name} ${COUPANG_SAVE_TEXT.entrySave}`}
            accessibilityHint={COUPANG_SAVE_TEXT.entryHint}
            textStyle="footnote"
            onPress={onSaveInApp}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: space.sm, paddingHorizontal: space.md },
  firstLine: {
    minHeight: FIRST_LINE_MIN_HEIGHT,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  checkSlot: { justifyContent: "center" },
  headPress: { flex: 1 },
  // 이름이 두 줄이 되어도 살 양·화살표는 첫 줄에 (3.5)
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
  },
  headStacked: { flexDirection: "column", alignItems: "flex-start" },
  name: { ...font.headline, flexGrow: 1, flexShrink: 1 },
  headEnd: { flexDirection: "row", alignItems: "center", gap: space.xs },
  amount: { ...font.headline, fontVariant: ["tabular-nums"] },
  sub: { ...font.subheadline, marginTop: space.xxs },
  indent: { marginLeft: NAME_INDENT },
  notice: { marginTop: space.xxs },
  button: { marginTop: space.xs },
  // 쿠팡에서 찾기 아래 8, 왼쪽 정렬 (55.2)
  saveInApp: { marginTop: space.xs, alignItems: "flex-start" },
  doneNotice: { marginBottom: space.xs },
});
