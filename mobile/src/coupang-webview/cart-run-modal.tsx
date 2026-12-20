import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useColors } from "../theme/use-colors";
import { CartConfirmStep } from "./cart-confirm-step";
import { CartRunFlow } from "./cart-run-flow";
import { CartRunHeader } from "./cart-run-header";
import type { CartRunItem } from "./cart-run-model";
import { endCartRunSession, takeCartRunSession } from "./cart-run-session";
import { CART_RUN_TEXT } from "./cart-run-text";

type Stage =
  | { kind: "confirm"; items: CartRunItem[]; notSignedIn: boolean; key: number }
  | { kind: "run"; items: CartRunItem[]; all: CartRunItem[]; key: number };

/**
 * 담는 화면 (design-v3 54.4, 전체 화면 모달 — 쓸어 닫히지 않는다): ① 확인 → 담기 시작 뒤 단계(CartRunFlow).
 * 바꾼 개수는 이 모달 안에서만 쓰고(로그인을 다녀오거나 돌아가도 그대로), 닫으면 버린다(F3-43 2번).
 */
export function CartRunModal() {
  const colors = useColors();
  const [session] = useState(takeCartRunSession);
  const [stage, setStage] = useState<Stage | null>(() =>
    session === null
      ? null
      : { kind: "confirm", items: session.items, notSignedIn: false, key: 0 },
  );

  useEffect(() => {
    if (session === null) router.back();
  }, [session]);

  if (session === null || stage === null) return null;

  function close() {
    endCartRunSession();
    router.back();
  }

  function confirmAgain(items: CartRunItem[], notSignedIn: boolean) {
    setStage((current) => ({
      kind: "confirm",
      items,
      notSignedIn,
      key: (current?.key ?? 0) + 1,
    }));
  }

  function start(items: CartRunItem[], counts: number[]) {
    const all = items.map((item, index) => ({
      ...item,
      count: counts[index] ?? item.count,
    }));
    setStage((current) => ({
      kind: "run",
      items: all.filter((item) => item.count > 0),
      all,
      key: (current?.key ?? 0) + 1,
    }));
  }

  if (stage.kind === "confirm") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
        <CartRunHeader title={CART_RUN_TEXT.title} />
        <CartConfirmStep
          key={stage.key}
          items={stage.items}
          excluded={session.excluded}
          notSignedIn={stage.notSignedIn}
          onCancel={close}
          onStart={(counts) => start(stage.items, counts)}
        />
      </View>
    );
  }

  // 담기 시작 때의 개수로 센다 (20.15 결과 목록): 0인 일반 줄 = 이번에 뺌, 0인 재고 확인 줄 = 재고 확인 (바-11)
  const zero = stage.all.filter((item) => item.count === 0);
  const stockZero = zero.filter((item) => item.stockCheck).length;
  return (
    <CartRunFlow
      key={stage.key}
      items={stage.items}
      excluded={{
        ...session.excluded,
        stock: session.excluded.stock + stockZero,
        skipped: zero.length - stockZero,
      }}
      today={session.today}
      onBack={(notSignedIn) => confirmAgain(stage.all, notSignedIn)}
      onResume={(remaining) => confirmAgain(remaining, false)}
      onClose={close}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
