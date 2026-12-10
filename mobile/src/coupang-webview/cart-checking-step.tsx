import { StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SecondaryButton } from "../ui/secondary-button";
import { CartRunBottomPanel } from "./cart-run-bottom-panel";
import { CART_RUN_TEXT } from "./cart-run-text";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";

/**
 * ② 쿠팡 확인 중 (design-v3 54.6): 쿠팡 로그인 쿠키 이름을 확인하는 동안(F3-47 1번). 웹뷰 자리는 바탕 canvas,
 * 아래 판은 진행 알림 줄 + **취소**(① 확인으로, 개수 그대로). 확인은 기기 안의 일이라 짧다.
 */
export function CartCheckingStep({ onCancel }: { onCancel: () => void }) {
  const colors = useColors();
  return (
    <>
      <View style={[styles.area, { backgroundColor: colors.canvas }]} />
      <CartRunBottomPanel padding="bar">
        <NoticeLine kind="progress" text={COUPANG_SIGN_IN_TEXT.checking} />
        <View style={styles.cancel}>
          <SecondaryButton label={CART_RUN_TEXT.cancel} onPress={onCancel} />
        </View>
      </CartRunBottomPanel>
    </>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
  cancel: { marginTop: space.sm },
});
