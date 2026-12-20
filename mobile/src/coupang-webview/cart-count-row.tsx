import { type RefObject, useId, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import {
  borderWidth,
  font,
  fontScale as fontScaleToken,
  radius,
  size,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { KeyboardDoneAccessory } from "../ui/keyboard-done-accessory";
import { SfSymbol } from "../ui/sf-symbol";
import { CART_COUNT_MAX } from "./cart-count-check";
import { cartCountSizeOf } from "./cart-count-size";
import type { CartRunItem } from "./cart-run-model";
import {
  CART_RUN_TEXT,
  confirmChangeAnnouncementOf,
  confirmSecondLineOf,
} from "./cart-run-text";
import { CartStepButton } from "./cart-step-button";
import type { KeyboardRowFit } from "./use-fit-row-above-keyboard";

type CartCountRowProps = {
  item: CartRunItem;
  text: string;
  /** 마지막으로 맞았던 개수 (둘째 줄·± 기준) */
  count: number;
  error: string | null;
  onType: (text: string) => void;
  onLeave: () => void;
  /** ±1. 바뀐 개수, 범위 밖이면 null */
  onStep: (delta: 1 | -1) => number | null;
  inputRef: RefObject<TextInputInstance | null>;
  /** 초점이 있는 동안 줄의 아래 끝(오류 줄 포함)을 완료 막대 위에 맞춘다 (54.5) */
  keyboardFit: KeyboardRowFit;
};

/**
 * 담기 확인의 품목 줄 (design-v3 54.5 "품목 줄", 20.15 C-21): 이름·둘째 줄 + − · 개수 칸 · +, 잘못되면 오류 줄.
 * VoiceOver: 개수 칸은 adjustable(위·아래로 쓸어 ±1), 이름 "{등심} 담을 개수", 힌트는 둘째 줄(54.11).
 * 재고 확인 줄(바-11)도 같은 줄이고, 둘째 줄 글과 힌트 앞의 "재고 확인"만 다르다.
 * 글자 배율 1.5 이상이면 개수 묶음을 글 아래 줄 왼쪽에 둔다(54.12). −·+·개수 칸은 글자 크기에 따라 커진다(54.5, 최소 44·52).
 */
export function CartCountRow({
  item,
  text,
  count,
  error,
  onType,
  onLeave,
  onStep,
  inputRef,
  keyboardFit,
}: CartCountRowProps) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= fontScaleToken.stackAt;
  const box = cartCountSizeOf(fontScale);
  // 오류 줄 아이콘을 글의 첫 줄 가운데에 (54.5 품목 줄 표)
  const errorFirstLine = Math.ceil(font.footnote.lineHeight * fontScale);
  const rowRef = useRef<HostInstance>(null);
  const [focused, setFocused] = useState(false);
  const doneBarId = `cart-count-done-${useId()}`;
  const secondLine = confirmSecondLineOf(item, count);

  function step(delta: 1 | -1) {
    const next = onStep(delta);
    if (next !== null) {
      AccessibilityInfo.announceForAccessibility(
        confirmChangeAnnouncementOf(item, next),
      );
    }
  }

  return (
    <View
      ref={rowRef}
      style={styles.row}
      onLayout={() => keyboardFit.onRowLayout(rowRef)}
    >
      <View style={[styles.main, stacked && styles.mainStacked]}>
        <View style={styles.texts}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.name,
              { color: count === 0 ? colors.inkMuted : colors.ink },
            ]}
          >
            {item.name}
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.second, { color: colors.inkMuted }]}
          >
            {secondLine}
          </Text>
        </View>
        <View style={styles.counter}>
          <CartStepButton
            glyph="−"
            accessibilityLabel={`${item.name} 하나 줄이기`}
            disabled={count <= 0}
            side={box.side}
            onPress={() => step(-1)}
          />
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={onType}
            onFocus={() => {
              setFocused(true);
              keyboardFit.onRowFocus(rowRef);
            }}
            onBlur={() => {
              setFocused(false);
              keyboardFit.onRowBlur(rowRef);
              onLeave();
            }}
            keyboardType="number-pad"
            selectTextOnFocus
            inputAccessoryViewID={doneBarId}
            accessibilityRole="adjustable"
            accessibilityLabel={`${item.name} 담을 개수`}
            accessibilityValue={{ text }}
            accessibilityHint={[
              // 재고 확인 줄은 묶음 머리말이 맡는 "재고 확인"을 힌트로 읽는다 (바-11, 54.11)
              item.stockCheck ? CART_RUN_TEXT.stockHeader : null,
              secondLine,
              error,
            ]
              .filter((part) => part !== null)
              .join(", ")
              .replaceAll(" · ", ", ")}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === "increment") step(1);
              if (event.nativeEvent.actionName === "decrement") step(-1);
            }}
            style={[
              styles.input,
              {
                minWidth: box.width,
                // W3 상한: 넘는 입력(1000, 붙여 넣은 -1.5)은 칸 안에서 가로로 넘겨 보인다 (54.5)
                maxWidth: box.maxWidth,
                minHeight: box.side,
                color: colors.ink,
                backgroundColor: colors.canvas,
                // 테두리 없음, 잘못되면 1 danger, 초점이면 2 accent (초점이 앞선다, 54.5)
                borderColor: focused ? colors.accent : colors.danger,
                borderWidth: focused
                  ? borderWidth.focus
                  : error !== null
                    ? borderWidth.control
                    : 0,
              },
            ]}
          />
          <CartStepButton
            glyph="+"
            accessibilityLabel={`${item.name} 하나 늘리기`}
            disabled={count >= CART_COUNT_MAX}
            side={box.side}
            onPress={() => step(1)}
          />
          <KeyboardDoneAccessory nativeID={doneBarId} />
        </View>
      </View>
      {error !== null && (
        <View style={styles.error}>
          <View style={[styles.errorIcon, { height: errorFirstLine }]}>
            <SfSymbol
              name="exclamationmark.circle.fill"
              size={size.iconSmall}
              color={colors.danger}
            />
          </View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.errorText, { color: colors.danger }]}
          >
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.cartRow,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    justifyContent: "center",
  },
  main: { flexDirection: "row", alignItems: "center", gap: space.xs },
  mainStacked: { flexDirection: "column", alignItems: "flex-start" },
  texts: { flex: 1, gap: space.xxs, alignSelf: "stretch" },
  name: { ...font.headline },
  second: { ...font.subheadline },
  // 세 칸 높이를 같게 (가장 높은 칸에 맞춰 늘린다)
  counter: { flexDirection: "row", alignItems: "stretch", gap: space.xxs },
  input: {
    ...font.body,
    borderRadius: radius.control,
    paddingHorizontal: space.xs,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  error: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    marginTop: space.xxs,
  },
  errorIcon: { justifyContent: "center" },
  errorText: { ...font.footnote, flex: 1 },
});
