import { router } from "expo-router";
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { ratio } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { CartRunBottomPanel } from "./cart-run-bottom-panel";
import { CartRunHeader } from "./cart-run-header";
import { CoupangSaveAmount } from "./coupang-save-amount";
import type { SaveDone } from "./coupang-save-model";
import { CoupangSavePanel } from "./coupang-save-panel";
import {
  type CoupangSaveSession,
  endCoupangSaveSession,
} from "./coupang-save-session";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import { CoupangSaveWebArea } from "./coupang-save-web-area";
import { COUPANG_SIGN_IN_TEXT } from "./coupang-sign-in-messages";
import { CoupangSignInStep } from "./coupang-sign-in-step";
import { useCoupangSave } from "./use-coupang-save";

function finish(done: SaveDone | null) {
  endCoupangSaveSession(done);
  router.back();
}

/**
 * 저장 화면의 내용 (design-v3 55.3~55.7): 쿠팡 확인 → (로그인 판) → 웹뷰 + 아래 판(55.4 상태 또는 55.5 1개의 양).
 * 머리는 단계마다: 로그인 판은 "쿠팡 로그인"(xmark가 모달을 닫는다), 그 밖은 "{목살} 상품 저장" + 뒤로(갈 수 있을 때만).
 */
export function CoupangSaveScreen({
  session,
}: {
  session: CoupangSaveSession;
}) {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const { target } = session;
  const save = useCoupangSave({ target, onFinish: finish });
  const busy = save.busy !== null;

  function confirmRemove() {
    Alert.alert(
      COUPANG_SAVE_TEXT.removeAlert.title,
      COUPANG_SAVE_TEXT.removeAlert.body(target.name),
      [
        { text: COUPANG_SAVE_TEXT.removeAlert.cancel, style: "cancel" },
        {
          text: COUPANG_SAVE_TEXT.removeAlert.confirm,
          style: "destructive",
          onPress: () => void save.remove(),
        },
      ],
    );
  }

  if (save.phase === "signin" && save.failure === null) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
        <CartRunHeader
          title={COUPANG_SIGN_IN_TEXT.title}
          close={{ onPress: save.close }}
        />
        <CoupangSignInStep
          purpose="save"
          onSignedIn={save.signedIn}
          onFailure={save.onFailure}
        />
      </View>
    );
  }

  const header = (
    <CartRunHeader
      title={COUPANG_SAVE_TEXT.title(target.name)}
      back={
        save.phase === "browse" &&
        save.failure === null &&
        save.nav?.canGoBack === true
          ? { onPress: () => save.webView.current?.goBack(), disabled: busy }
          : undefined
      }
      close={{ onPress: save.close, disabled: busy }}
    />
  );

  if (save.phase !== "browse") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
        {header}
        {save.failure === null ? (
          <>
            <View style={styles.area} />
            <CartRunBottomPanel padding="bar">
              <NoticeLine
                kind="progress"
                text={COUPANG_SIGN_IN_TEXT.checking}
              />
            </CartRunBottomPanel>
          </>
        ) : (
          <CoupangSaveWebArea
            web={save.web}
            webViewRef={save.webView}
            failure={save.failure}
            shielded={false}
            onNavigationState={save.onNavigationState}
            onPageMessage={save.onPageMessage}
            onFailure={save.onFailure}
            onFailureAction={
              save.failure === "offline" ? save.reopen : save.close
            }
          />
        )}
      </View>
    );
  }

  const showPanel = save.failure === null || save.amount !== null;
  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      {header}
      <KeyboardAvoidingView behavior="padding" style={styles.area}>
        <CoupangSaveWebArea
          web={save.web}
          webViewRef={save.webView}
          failure={save.failure}
          shielded={save.busy === "saving"}
          onNavigationState={save.onNavigationState}
          onPageMessage={save.onPageMessage}
          onFailure={save.onFailure}
          onFailureAction={
            save.failure === "offline" ? save.reopen : save.close
          }
        />
        {showPanel && (
          <CartRunBottomPanel padding="bar">
            <ScrollView
              testID="coupang-save-panel"
              style={{ maxHeight: height * ratio.savePanelMax }}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
              {save.amount === null ? (
                <CoupangSavePanel
                  state={save.panel}
                  target={target}
                  busy={save.busy}
                  notice={save.notice}
                  onAmount={save.openAmount}
                  onReload={save.reload}
                  onRemove={confirmRemove}
                />
              ) : (
                <CoupangSaveAmount
                  target={target}
                  entry={save.amount}
                  saving={save.busy === "saving"}
                  notice={save.notice}
                  onType={save.typeAmount}
                  onCancel={save.cancelAmount}
                  onSave={save.save}
                />
              )}
            </ScrollView>
          </CartRunBottomPanel>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  area: { flex: 1 },
});
