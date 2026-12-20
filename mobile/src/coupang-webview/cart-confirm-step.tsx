import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { CartCountGroup } from "./cart-count-group";
import { CartRunBottomPanel } from "./cart-run-bottom-panel";
import type { CartRunItem } from "./cart-run-model";
import { CartRunScroll } from "./cart-run-scroll";
import {
  CART_RUN_TEXT,
  type CartExcluded,
  excludedLineOf,
} from "./cart-run-text";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";
import { useCartConfirm } from "./use-cart-confirm";
import { useFitRowAboveKeyboard } from "./use-fit-row-above-keyboard";

type CartConfirmStepProps = {
  items: readonly CartRunItem[];
  /** 빠지는 품목 (이번에 뺌은 여기서 센다) */
  excluded: Omit<CartExcluded, "skipped">;
  /** 쿠팡 로그인 판을 로그인하지 않고 닫고 돌아왔다 (54.6 xmark) */
  notSignedIn: boolean;
  onCancel: () => void;
  /** 그때의 개수 (0인 줄 포함) */
  onStart: (counts: number[]) => void;
};

/**
 * ① 확인 (design-v3 54.5, 20.15 "누르기 전 확인"): 제목, 품목 묶음(개수 바꾸기), 재고 확인 묶음(바-11, 머리말·꼬리말),
 * 빠지는 품목, 다른 기기 안내, 주의, 아래 단추 막대.
 * 막는 안내가 있으면 **담기 시작**은 누를 수 없는 모양이지만 닿고, 누르면 첫 잘못된 칸(모두 0이면 첫 칸)으로 간다.
 * 글자 배율 1.5 이상이면 단추를 내용 끝에 위아래로 쌓는다.
 */
export function CartConfirmStep({
  items,
  excluded,
  notSignedIn,
  onCancel,
  onStart,
}: CartConfirmStepProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const confirm = useCartConfirm(items);
  const inputs = useRef(
    items.map(() => ({ current: null as TextInputInstance | null })),
  ).current;
  const title = useRef<HostInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const keyboardFit = useFitRowAboveKeyboard(scrollRef);

  // 단계가 바뀌면 초점은 제목 (54.11)
  useEffect(() => {
    const handle = findNodeHandle(title.current);
    if (typeof handle === "number") {
      AccessibilityInfo.setAccessibilityFocus(handle);
    }
  }, []);

  const generalIndexes = items.flatMap((item, index) =>
    item.stockCheck ? [] : [index],
  );
  const stockIndexes = items.flatMap((item, index) =>
    item.stockCheck ? [index] : [],
  );
  // 재고 확인 = 상품을 저장하지 않은 상시 재고(장보기에서 셈) + 지금 0인 재고 확인 줄 (20.15 셈 표 ①·④)
  const excludedLine = excludedLineOf(
    {
      ...excluded,
      stock: excluded.stock + confirm.stockZeroCount,
      skipped: confirm.skippedCount,
    },
    true,
  );
  const blockText =
    confirm.block === "invalid"
      ? CART_RUN_TEXT.blockedByInvalid
      : confirm.block === "zero"
        ? CART_RUN_TEXT.blockedByZero
        : confirm.block === "stock-zero"
          ? CART_RUN_TEXT.blockedByStockZero
          : null;
  const titleText =
    confirm.titleCount > 0
      ? CART_RUN_TEXT.confirmTitle(confirm.titleCount)
      : confirm.stockOnly
        ? CART_RUN_TEXT.confirmStockOnly
        : CART_RUN_TEXT.confirmNothing;

  function start() {
    if (confirm.block !== null) {
      inputs[confirm.focusIndex]?.current?.focus();
      return;
    }
    onStart(confirm.counts);
  }

  const buttons = (
    <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
      <View style={!stacked && styles.half}>
        <SecondaryButton label={CART_RUN_TEXT.cancel} onPress={onCancel} />
      </View>
      <View style={!stacked && styles.half}>
        <PrimaryButton
          label={CART_RUN_TEXT.start}
          onPress={start}
          lookDisabled={blockText === null ? undefined : { hint: blockText }}
        />
      </View>
    </View>
  );

  const block =
    blockText === null ? null : confirm.block === "invalid" ? (
      <NoticeLine kind="failure" text={blockText} />
    ) : (
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityLiveRegion="polite"
        style={[styles.zero, { color: colors.inkMuted }]}
      >
        {blockText}
      </Text>
    );

  return (
    <>
      <CartRunScroll
        bottom={space.lg}
        testID="cart-confirm"
        scrollRef={scrollRef}
      >
        {notSignedIn && (
          <View style={styles.notSignedIn}>
            <NoticeLine kind="notice" text={COUPANG_SIGN_IN_TEXT.notSignedIn} />
          </View>
        )}
        <Text
          ref={title}
          accessibilityRole="header"
          lineBreakStrategyIOS="hangul-word"
          style={[styles.title, { color: colors.ink }]}
        >
          {titleText}
        </Text>
        {generalIndexes.length > 0 && (
          <View style={styles.group}>
            <CartCountGroup
              items={items}
              indexes={generalIndexes}
              confirm={confirm}
              inputs={inputs}
              keyboardFit={keyboardFit}
            />
          </View>
        )}
        {stockIndexes.length > 0 && (
          <>
            <Text
              accessibilityRole="header"
              lineBreakStrategyIOS="hangul-word"
              style={[
                styles.stockNote,
                generalIndexes.length > 0
                  ? styles.stockHeaderAfterGroup
                  : styles.stockHeaderAfterTitle,
                { color: colors.inkMuted },
              ]}
            >
              {CART_RUN_TEXT.stockHeader}
            </Text>
            <View style={styles.stockGroup}>
              <CartCountGroup
                items={items}
                indexes={stockIndexes}
                confirm={confirm}
                inputs={inputs}
                keyboardFit={keyboardFit}
              />
            </View>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[
                styles.stockNote,
                styles.stockFooter,
                { color: colors.inkMuted },
              ]}
            >
              {CART_RUN_TEXT.stockFooter}
            </Text>
          </>
        )}
        {excludedLine !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.muted, { color: colors.inkMuted }]}
          >
            {excludedLine}
          </Text>
        )}
        <View style={styles.otherDevice}>
          <SfSymbol
            name="info.circle.fill"
            textStyle="subheadline"
            color={colors.inkMuted}
          />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.otherDeviceText, { color: colors.inkMuted }]}
          >
            {CART_RUN_TEXT.otherDevice}
          </Text>
        </View>
        <View style={styles.caution}>
          <NoticeLine
            kind="notice"
            text={CART_RUN_TEXT.caution}
            textStyle="subheadline"
          />
        </View>
        {stacked && (
          <View style={styles.stackedEnd}>
            {block}
            {buttons}
          </View>
        )}
      </CartRunScroll>
      {!stacked && (
        <CartRunBottomPanel padding="bar">
          {block !== null && <View style={styles.blockAbove}>{block}</View>}
          {buttons}
        </CartRunBottomPanel>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  notSignedIn: { marginBottom: space.sm },
  title: { ...font.title3 },
  group: { marginTop: space.sm },
  // 재고 확인 묶음 (54.5): 일반 묶음 → 24 → 머리말 → 8 → 묶음 → 8 → 꼬리말. 일반 묶음이 없으면 제목 → 12 → 머리말.
  // 머리말·꼬리말 좌우 32 = 화면 16 + 칸 안쪽 16 (v2 1.7)
  stockNote: { ...font.footnote, paddingHorizontal: space.md },
  stockHeaderAfterGroup: { marginTop: space.lg },
  stockHeaderAfterTitle: { marginTop: space.sm },
  stockGroup: { marginTop: space.xs },
  stockFooter: { marginTop: space.xs },
  muted: { ...font.subheadline, marginTop: space.sm },
  otherDevice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    marginTop: space.sm,
  },
  otherDeviceText: { ...font.subheadline, flex: 1 },
  caution: { marginTop: space.sm },
  stackedEnd: { marginTop: space.lg, gap: space.xs },
  blockAbove: { marginBottom: space.xs },
  zero: { ...font.footnote },
  buttons: { flexDirection: "row", gap: space.xs },
  buttonsStacked: { flexDirection: "column" },
  half: { flex: 1 },
});
