import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { useColors } from "../theme/use-colors";
import { CartBeforeFailure } from "./cart-before-failure";
import { CartCheckingStep } from "./cart-checking-step";
import { CartResultStep } from "./cart-result-step";
import { CartRunHeader } from "./cart-run-header";
import type { CartRunItem, CartRunRow } from "./cart-run-model";
import { CART_RUN_TEXT, type CartExcluded } from "./cart-run-text";
import { CartRunningStep } from "./cart-running-step";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";
import { CoupangSignInStep } from "./coupang-sign-in-step";
import { useCartRun } from "./use-cart-run";

type CartRunFlowProps = {
  /** 담을 품목 (개수 1 이상) */
  items: readonly CartRunItem[];
  excluded: CartExcluded;
  today: string;
  /** ① 확인으로 (개수 그대로). notSignedIn: 로그인 판을 로그인하지 않고 닫음 */
  onBack: (notSignedIn: boolean) => void;
  /** 남은 품목 담기: 남은 품목을 이번에 쓴 개수로 ① 확인부터 */
  onResume: (remaining: CartRunItem[]) => void;
  onClose: () => void;
};

/**
 * 담기 시작 뒤의 단계: ② 쿠팡 확인 → (쿠팡 로그인) → ③ 담는 동안 → ④ 결과 / 담기 전 실패 (design-v3 54.4 표·54.6~54.9).
 * 단계 사이는 움직임 없이 바로 바뀐다.
 */
export function CartRunFlow({
  items,
  excluded,
  today,
  onBack,
  onResume,
  onClose,
}: CartRunFlowProps) {
  const colors = useColors();
  const run = useCartRun({ items, today });
  const { phase } = run;

  function signedIn() {
    AccessibilityInfo.announceForAccessibility(
      COUPANG_SIGN_IN_TEXT.signedInAnnouncement,
    );
    run.signedIn();
  }

  function remainingOf(rows: readonly CartRunRow[]): CartRunItem[] {
    return rows
      .filter((row) => row.result.kind === "remaining")
      .map((row) => row.item);
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      {phase.kind === "signin" ? (
        <CartRunHeader
          title={COUPANG_SIGN_IN_TEXT.title}
          close={{
            onPress: () => onBack(true),
            accessibilityLabel: COUPANG_SIGN_IN_TEXT.closeLabel,
          }}
        />
      ) : phase.kind === "result" ? (
        <CartRunHeader
          title={CART_RUN_TEXT.title}
          close={{ onPress: onClose }}
        />
      ) : phase.kind === "before-failure" ? (
        <CartRunHeader
          title={CART_RUN_TEXT.title}
          close={{
            onPress: () =>
              phase.failure === "offline" ? onBack(false) : onClose(),
          }}
        />
      ) : (
        <CartRunHeader title={CART_RUN_TEXT.title} />
      )}
      {phase.kind === "checking" && (
        <CartCheckingStep onCancel={() => onBack(false)} />
      )}
      {phase.kind === "signin" && (
        <CoupangSignInStep
          purpose="cart"
          onSignedIn={signedIn}
          onFailure={run.signInFailed}
        />
      )}
      {phase.kind === "running" &&
        run.webView !== null &&
        items[phase.index] !== undefined && (
          <CartRunningStep
            webView={run.webView}
            ordinal={phase.index + 1}
            total={items.length}
            item={items[phase.index] as CartRunItem}
            stopping={phase.stopping}
            onStop={run.stop}
          />
        )}
      {phase.kind === "result" && (
        <CartResultStep
          rows={phase.rows}
          stopReason={phase.stopReason}
          excluded={excluded}
          onResume={() => onResume(remainingOf(phase.rows))}
          onClose={onClose}
        />
      )}
      {phase.kind === "before-failure" && (
        <CartBeforeFailure
          failure={phase.failure}
          onAction={(action) => (action === "back" ? onBack(false) : onClose())}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
