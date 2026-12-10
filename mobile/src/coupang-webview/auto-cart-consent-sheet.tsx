import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  font,
  fontWeight,
  haptic,
  layout,
  radius,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { SheetHeader } from "../ui/sheet-header";
import { agreeToAutoCartConsent } from "./agree-to-auto-cart-consent";
import { settleAutoCartConsent } from "./auto-cart-consent-flow";
import {
  AUTO_CART_CONSENT_ERROR_TEXT,
  AUTO_CART_CONSENT_TEXT,
  AUTO_CART_UPDATE_APP_TEXT,
  isConsentTextOutdated,
} from "./auto-cart-consent-text";

/**
 * 쿠팡 위험 안내 동의 시트 (design-v3 54.3, F3-49). 장보기의 "모두 담기"를 눌렀고 동의가 없을 때만 뜬다.
 * - 위험을 알고 동의: 앱에 든 문구 버전을 보낸다. 처리 중에는 두 단추와 쓸어 닫기를 막는다. 성공하면 닫고 장보기가 이어 간다.
 * - 동의하지 않음·쓸어 닫기: 아무것도 보내지 않고 닫는다.
 * - 앱에 든 버전 < 서버 버전(또는 400): "앱을 업데이트해 주세요"로 바뀐다. 403은 닫고 장보기가 꺼진 모양으로 다시 읽는다.
 */
export function AutoCartConsentSheet() {
  const colors = useColors();
  const box = useSheetGroupColors().group;
  const { fontScale } = useWindowDimensions();
  const { serverVersion } = useLocalSearchParams<{ serverVersion?: string }>();
  const [outdated, setOutdated] = useState(
    serverVersion !== undefined && isConsentTextOutdated(serverVersion),
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  // 쓸어 닫기·닫기 = 동의하지 않음 (이미 결과를 알렸으면 아무 일 없음)
  useEffect(() => () => settleAutoCartConsent("declined"), []);

  function close(outcome: "agreed" | "declined" | "disabled") {
    settleAutoCartConsent(outcome);
    router.back();
  }

  async function agree() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const result = await agreeToAutoCartConsent();
    setBusy(false);
    if (result === "success") {
      close("agreed");
      return;
    }
    if (result === "disabled") {
      close("disabled");
      return;
    }
    if (result === "outdated") {
      setOutdated(true);
      return;
    }
    haptic.error();
    setFailure(
      result === "offline"
        ? AUTO_CART_CONSENT_ERROR_TEXT.unreachable
        : AUTO_CART_CONSENT_ERROR_TEXT.failed,
    );
  }

  const text = AUTO_CART_CONSENT_TEXT;
  return (
    <>
      <Stack.Screen
        options={{
          gestureEnabled: !busy,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <SheetHeader title={text.title} scrolled={scrolled} />
      <ScrollView
        testID="auto-cart-consent-sheet"
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
      >
        <View
          style={[styles.content, { maxWidth: layout.readableMax * fontScale }]}
        >
          {outdated ? (
            <>
              <Text
                accessibilityRole="header"
                lineBreakStrategyIOS="hangul-word"
                style={[styles.updateTitle, { color: colors.ink }]}
              >
                {AUTO_CART_UPDATE_APP_TEXT.title}
              </Text>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.body, { color: colors.ink }]}
              >
                {AUTO_CART_UPDATE_APP_TEXT.body}
              </Text>
              <View style={styles.actions}>
                <SecondaryButton
                  label={AUTO_CART_UPDATE_APP_TEXT.close}
                  onPress={() => close("declined")}
                />
              </View>
            </>
          ) : (
            <>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.body, { color: colors.ink }]}
              >
                {text.intro}
              </Text>
              <View
                accessibilityRole="list"
                style={[styles.box, { backgroundColor: box }]}
              >
                {text.items.map((pieces) => (
                  <View key={pieces[0].text} style={styles.item}>
                    <Text
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                      style={[styles.body, { color: colors.ink }]}
                    >
                      •
                    </Text>
                    <Text
                      lineBreakStrategyIOS="hangul-word"
                      style={[
                        styles.body,
                        styles.itemText,
                        { color: colors.ink },
                      ]}
                    >
                      {pieces.map((piece) => (
                        <Text
                          key={piece.text}
                          style={piece.strong ? styles.strong : undefined}
                        >
                          {piece.text}
                        </Text>
                      ))}
                    </Text>
                  </View>
                ))}
              </View>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.note, { color: colors.inkMuted }]}
              >
                {text.note}
              </Text>
              <View style={styles.actions}>
                {failure !== null && (
                  <NoticeLine kind="failure" text={failure} />
                )}
                <PrimaryButton
                  label={text.agree}
                  busy={busy}
                  busyLabel={text.agreeing}
                  onPress={() => void agree()}
                />
                <SecondaryButton
                  label={text.decline}
                  disabled={busy}
                  onPress={() => close("declined")}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingTop: space.md, paddingBottom: space.md },
  content: { width: "100%", alignSelf: "center", paddingHorizontal: space.md },
  body: { ...font.body },
  updateTitle: { ...font.headline, marginBottom: space.xs },
  box: {
    marginTop: space.md,
    borderRadius: radius.control,
    padding: space.sm,
    gap: space.sm,
  },
  item: { flexDirection: "row", gap: space.xs },
  itemText: { flex: 1 },
  strong: { fontWeight: fontWeight.semibold },
  note: { ...font.footnote, marginTop: space.sm },
  actions: { gap: space.xs, marginTop: space.lg },
});
