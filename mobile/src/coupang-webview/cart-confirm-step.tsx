import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  type HostInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { CartCountRow } from "./cart-count-row";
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
 * ① 확인 (design-v3 54.5, 20.15 "누르기 전 확인"): 제목, 품목 묶음(개수 바꾸기), 빠지는 품목, 다른 기기 안내, 주의, 아래 단추 막대.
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

  // 단계가 바뀌면 초점은 제목 (54.11)
  useEffect(() => {
    const handle = findNodeHandle(title.current);
    if (typeof handle === "number") {
      AccessibilityInfo.setAccessibilityFocus(handle);
    }
  }, []);

  const excludedLine = excludedLineOf(
    { ...excluded, skipped: confirm.skippedCount },
    true,
  );
  const blockText =
    confirm.block === "invalid"
      ? CART_RUN_TEXT.blockedByInvalid
      : confirm.block === "zero"
        ? CART_RUN_TEXT.blockedByZero
        : null;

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
      <CartRunScroll bottom={space.lg} testID="cart-confirm">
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
          {confirm.titleCount === 0
            ? CART_RUN_TEXT.confirmNothing
            : CART_RUN_TEXT.confirmTitle(confirm.titleCount)}
        </Text>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {items.map((item, index) => (
            <View
              key={item.ingredientId}
              style={
                index > 0 && [styles.separated, { borderTopColor: colors.line }]
              }
            >
              <CartCountRow
                item={item}
                text={confirm.fields[index]?.text ?? ""}
                count={confirm.fields[index]?.last ?? 0}
                error={confirm.errorOf(index)}
                onType={(text) => confirm.type(index, text)}
                onLeave={() => confirm.leave(index)}
                onStep={(delta) => confirm.step(index, delta)}
                inputRef={inputs[index] ?? { current: null }}
              />
            </View>
          ))}
        </View>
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
  group: {
    marginTop: space.sm,
    borderRadius: radius.group,
    overflow: "hidden",
  },
  separated: { borderTopWidth: StyleSheet.hairlineWidth },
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
