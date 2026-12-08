import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font, haptic, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "../ui/native-availability";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { ReadableScroll } from "../ui/readable-scroll";
import { SecondaryButton } from "../ui/secondary-button";
import { type CodeBoxState, PairingCodeBox } from "./pairing-code-box";
import { remainingSeconds } from "./pairing-countdown";
import {
  COPIED,
  COPY,
  NEW_CODE,
  NEW_CODE_BUSY,
  PAIRING_AUTO_CART_DISABLED,
  PAIRING_FAILED,
  PAIRING_FOOTNOTE,
  PAIRING_INTRO,
  PAIRING_OFFLINE,
} from "./pairing-messages";
import { usePairingCode } from "./use-pairing-code";

/**
 * 확장 연결 (design-v3 35.2): 설정 탭 안으로 밀어 들어온 화면. 작은 제목 **확장 연결**, 뒤로 **‹ 설정**, 막대 단추 없음.
 * 설명 → 24 → 코드 상자 → 16 → 복사 → 8 → 새 코드 받기 → 8 → 꼬리 글. 실패는 상자 아래 16의 알림 줄.
 */
export function ExtensionPairingScreen() {
  const colors = useColors();
  const pairing = usePairingCode();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const seconds =
    pairing.code === null
      ? 0
      : remainingSeconds(pairing.code.expiresAt, pairing.now);
  const box: CodeBoxState =
    pairing.code !== null
      ? seconds > 0
        ? { kind: "code", code: pairing.code.code, seconds }
        : { kind: "expired" }
      : pairing.loading !== null
        ? { kind: "loading" }
        : { kind: "none" };
  const expired = box.kind === "expired";
  const copied = box.kind === "code" && copiedCode === box.code;

  async function copy() {
    if (box.kind !== "code" || !nativeAvailability.clipboard) return;
    const Clipboard =
      require("expo-clipboard") as typeof import("expo-clipboard");
    // 띄어쓰기 없는 8자리
    await Clipboard.setStringAsync(box.code);
    haptic.success();
    setCopiedCode(box.code);
  }

  if (pairing.disabled) {
    return (
      <ReadableScroll testID="extension-pairing-screen">
        <View style={styles.content}>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.intro, { color: colors.ink }]}
          >
            {PAIRING_AUTO_CART_DISABLED}
          </Text>
        </View>
      </ReadableScroll>
    );
  }

  const renewBusy = pairing.loading === "renewing";
  const renewDisabled = pairing.loading === "first";
  return (
    <ReadableScroll testID="extension-pairing-screen">
      <View style={styles.content}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.intro, { color: colors.inkMuted }]}
        >
          {PAIRING_INTRO}
        </Text>
        <View style={styles.box}>
          <PairingCodeBox state={box} />
        </View>
        {pairing.failure !== null && (
          <View style={styles.notice}>
            <NoticeLine
              kind="failure"
              text={
                pairing.failure === "offline" ? PAIRING_OFFLINE : PAIRING_FAILED
              }
              action={{ label: "다시 시도", onPress: pairing.retry }}
            />
          </View>
        )}
        <View style={styles.buttons}>
          <SecondaryButton
            label={copied ? COPIED : COPY}
            icon={copied ? "checkmark" : undefined}
            disabled={box.kind !== "code"}
            onPress={copy}
          />
          {expired ? (
            <PrimaryButton
              label={NEW_CODE}
              busy={renewBusy}
              busyLabel={NEW_CODE_BUSY}
              onPress={pairing.renew}
            />
          ) : (
            <SecondaryButton
              label={NEW_CODE}
              busy={renewBusy}
              busyLabel={NEW_CODE_BUSY}
              disabled={renewDisabled}
              onPress={pairing.renew}
            />
          )}
        </View>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.footnote, { color: colors.inkMuted }]}
        >
          {PAIRING_FOOTNOTE}
        </Text>
      </View>
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.md, paddingTop: space.md },
  intro: { ...font.body },
  box: { marginTop: space.lg },
  notice: { marginTop: space.md },
  buttons: { marginTop: space.md, gap: space.xs },
  footnote: { ...font.footnote, marginTop: space.xs },
});
