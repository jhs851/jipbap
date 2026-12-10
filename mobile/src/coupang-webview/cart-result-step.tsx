import { useEffect, useRef } from "react";
import {
  Linking,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { font, haptic, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { CartResultRow } from "./cart-result-row";
import {
  type CartRunRow,
  hasCartedSomething,
  type StopReason,
  tallyOf,
} from "./cart-run-model";
import { CartRunScroll } from "./cart-run-scroll";
import {
  CART_RUN_TEXT,
  type CartExcluded,
  excludedLineOf,
  resultRowOf,
  resultTitleOf,
  STOP_NOTICE,
} from "./cart-run-text";

/**
 * 쿠팡 장바구니 화면 (앱 밖으로 연다: 쿠팡 앱이 있으면 쿠팡 앱, 없으면 Safari — v2 3.4와 같은 열기).
 * 근거: 시험 앱 1 out.jsonl에서 모바일 웹뷰가 연 장바구니 주소(`cart.coupang.com/cartView.pang`, 12회). 쿠팡 앱이 이 주소를
 * 받는지는 **안 됨(15/15 실기기, 2026-12-11)**: 쿠팡 앱이 깔린 아이폰에서도 Safari가 열린다 — 이 주소는 쿠팡 앱의 유니버설 링크가 아니다.
 * 쿠팡 앱 장바구니를 여는 스킴은 실제 기록에 근거가 없어 쓰지 않는다(`coupang://cart`는 우리 시험 앱의 가짜 값, 실제로 본
 * `coupang://cart_from_mweb?…`·`coupang://addCart?…`는 담기 동작이다 — stack-v2 E.15.18 (다)).
 */
export const COUPANG_CART_URL = "https://cart.coupang.com/cartView.pang";

type CartResultStepProps = {
  rows: readonly CartRunRow[];
  stopReason: StopReason | null;
  excluded: CartExcluded;
  onResume: () => void;
  onClose: () => void;
};

/**
 * ④ 결과 (design-v3 54.8): 첫 줄 셈, 빠지는 품목, 멈춘 이유 알림 줄(54.9의 넷), 결과 묶음, 장바구니 안내, 단추 위아래.
 * 진동은 결과가 보이는 순간 한 번: 모두 담음 success, 실패·멈춘 이유 있음 warning, 멈추기로만 멈춤은 없음(v2 1.10).
 * 실패 줄이 있으면 첫 실패 줄이 보이게 스크롤해 둔다.
 */
export function CartResultStep({
  rows,
  stopReason,
  excluded,
  onResume,
  onClose,
}: CartResultStepProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const groupTop = useRef(0);
  const scrolledToFailure = useRef(false);
  const tally = tallyOf(rows);
  const allAdded =
    tally.failed === 0 && tally.remaining === 0 && tally.soldOut === 0;
  const notice = stopReason === null ? undefined : STOP_NOTICE[stopReason];
  const carted = hasCartedSomething(rows);
  const remaining = rows.some((row) => row.result.kind === "remaining");
  const canResume =
    remaining && stopReason !== "blocked" && stopReason !== "webview_failed";
  const texts = rows.map((row) => resultRowOf(row.item, row.result));
  const firstFailure = texts.findIndex((text) => text.mark === "failed");

  // biome-ignore lint/correctness/useExhaustiveDependencies: 결과가 보이는 순간 한 번
  useEffect(() => {
    if (allAdded) void haptic.success();
    // 품절만 있어도 warning (design-v3 54.8 "진동")
    else if (tally.failed > 0 || tally.soldOut > 0 || notice !== undefined) {
      void haptic.warning();
    }
  }, []);

  return (
    <CartRunScroll
      bottom={insets.bottom + space.lg}
      scrollRef={scroll}
      testID="cart-result"
    >
      <Text
        accessibilityLiveRegion="polite"
        lineBreakStrategyIOS="hangul-word"
        style={[styles.title, { color: allAdded ? colors.ok : colors.ink }]}
      >
        {allAdded ? `✓ ${resultTitleOf(tally)}` : resultTitleOf(tally)}
      </Text>
      {excludedLineOf(excluded, false) !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.excluded, { color: colors.inkMuted }]}
        >
          {excludedLineOf(excluded, false)}
        </Text>
      )}
      {notice !== undefined && (
        <View style={styles.block}>
          <NoticeLine
            kind={notice.kind}
            text={notice.text}
            textStyle="subheadline"
          />
        </View>
      )}
      <View
        onLayout={(event) => {
          groupTop.current = event.nativeEvent.layout.y;
        }}
        style={[
          styles.group,
          styles.block,
          { backgroundColor: colors.surface },
        ]}
      >
        {rows.map((row, index) => (
          <View
            key={row.item.ingredientId}
            style={
              index > 0 && [styles.separated, { borderTopColor: colors.line }]
            }
          >
            <CartResultRow
              item={row.item}
              row={texts[index] ?? resultRowOf(row.item, row.result)}
              onLayout={(y) => {
                if (index !== firstFailure || scrolledToFailure.current) return;
                scrolledToFailure.current = true;
                scroll.current?.scrollTo({
                  y: Math.max(0, groupTop.current + y - space.md),
                  animated: false,
                });
              }}
            />
          </View>
        ))}
      </View>
      {carted && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.note, { color: colors.inkMuted }]}
        >
          {CART_RUN_TEXT.cartNote}
        </Text>
      )}
      <View style={styles.buttons}>
        {carted && (
          <PrimaryButton
            label={CART_RUN_TEXT.openCart}
            trailingIcon="arrow.up.right.square"
            onPress={() => void Linking.openURL(COUPANG_CART_URL)}
          />
        )}
        {canResume && (
          <SecondaryButton label={CART_RUN_TEXT.resume} onPress={onResume} />
        )}
        <SecondaryButton label={CART_RUN_TEXT.close} onPress={onClose} />
      </View>
    </CartRunScroll>
  );
}

const styles = StyleSheet.create({
  title: { ...font.headline },
  excluded: { ...font.subheadline, marginTop: space.xxs },
  block: { marginTop: space.sm },
  group: { borderRadius: radius.group, overflow: "hidden" },
  separated: { borderTopWidth: StyleSheet.hairlineWidth },
  note: { ...font.footnote, marginTop: space.sm },
  buttons: { marginTop: space.lg, gap: space.xs },
});
