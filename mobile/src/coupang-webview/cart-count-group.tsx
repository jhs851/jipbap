import type { RefObject } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { radius } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CartCountRow } from "./cart-count-row";
import type { CartRunItem } from "./cart-run-model";
import type { useCartConfirm } from "./use-cart-confirm";
import type { KeyboardRowFit } from "./use-fit-row-above-keyboard";

type CartCountGroupProps = {
  items: readonly CartRunItem[];
  /** 이 묶음에 그릴 줄의 차례 (확인 전체 목록에서의 자리) */
  indexes: readonly number[];
  confirm: ReturnType<typeof useCartConfirm>;
  inputs: readonly RefObject<TextInputInstance | null>[];
  keyboardFit: KeyboardRowFit;
};

/** 담기 확인의 품목 묶음 (v2 1.7 묶음 목록, 칸 사이 구분선). 일반 품목 묶음과 재고 확인 묶음(바-11, 54.5)이 같은 모양이다 */
export function CartCountGroup({
  items,
  indexes,
  confirm,
  inputs,
  keyboardFit,
}: CartCountGroupProps) {
  const colors = useColors();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }]}>
      {indexes.map((index, at) => {
        const item = items[index];
        if (item === undefined) return null;
        return (
          <View
            key={item.ingredientId}
            style={
              at > 0 && [styles.separated, { borderTopColor: colors.line }]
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
              keyboardFit={keyboardFit}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.group, overflow: "hidden" },
  separated: { borderTopWidth: StyleSheet.hairlineWidth },
});
