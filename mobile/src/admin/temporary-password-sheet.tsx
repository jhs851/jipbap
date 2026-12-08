import { router, Stack } from "expo-router";
import { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { font, haptic, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "../ui/native-availability";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { SheetHeader } from "../ui/sheet-header";
import {
  COPIED,
  COPY,
  TEMPORARY_PASSWORD_NOTE,
  TEMPORARY_PASSWORD_SHEET_TITLE,
  temporaryPasswordBody,
} from "./admin-messages";
import {
  closeIssuedPassword,
  readIssuedPassword,
} from "./temporary-password-store";

/**
 * 임시 비밀번호 시트 (design-v3 32.4 3번): 크게 한 단계, 닫기 단추 없음, 쓸어 닫기 막음·손잡이 없음(화면 설정).
 * 머리는 33.2-1 (스크롤 밖 고정, 스크롤했을 때만 구분선). 비밀번호 상자 바탕은 시트 안 상자 규칙(밝은 canvas, 어두운 surfaceMuted).
 * 비밀번호는 메모리에만 있고 **닫기**를 누르면 버린다. 복사는 붙여 넣기 판(그 네이티브가 든 빌드에서만 단추가 보인다).
 */
export function TemporaryPasswordSheet() {
  const colors = useColors();
  const dark = useColorScheme() === "dark";
  const [issued] = useState(readIssuedPassword);
  const [copied, setCopied] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  function close() {
    closeIssuedPassword();
    router.back();
  }

  async function copy() {
    if (issued === null) return;
    const Clipboard =
      require("expo-clipboard") as typeof import("expo-clipboard");
    await Clipboard.setStringAsync(issued.password);
    setCopied(true);
    haptic.success();
  }

  return (
    <>
      <Stack.Screen
        options={{ contentStyle: { backgroundColor: colors.surface } }}
      />
      <SheetHeader title={TEMPORARY_PASSWORD_SHEET_TITLE} scrolled={scrolled} />
      <ScrollView
        testID="temporary-password-sheet"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
      >
        {issued !== null && (
          <>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.body, { color: colors.ink }]}
            >
              {temporaryPasswordBody(issued.name, issued.until)}
            </Text>
            <View
              style={[
                styles.box,
                {
                  backgroundColor: dark ? colors.surfaceMuted : colors.canvas,
                },
              ]}
            >
              <Text
                lineBreakStrategyIOS="hangul-word"
                selectable
                accessibilityLabel={[...issued.password].join(" ")}
                style={[styles.password, { color: colors.ink }]}
              >
                {issued.password}
              </Text>
            </View>
            {nativeAvailability.clipboard && (
              <View style={styles.copy}>
                <SecondaryButton
                  label={copied ? COPIED : COPY}
                  icon={copied ? "checkmark" : undefined}
                  onPress={() => void copy()}
                />
              </View>
            )}
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.note, { color: colors.inkMuted }]}
            >
              {TEMPORARY_PASSWORD_NOTE}
            </Text>
          </>
        )}
        <View style={styles.close}>
          <PrimaryButton label="닫기" onPress={close} />
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: space.md },
  body: { ...font.body },
  box: {
    marginTop: space.lg,
    borderRadius: radius.control,
    padding: space.md,
    alignItems: "center",
  },
  password: {
    ...font.title2,
    fontVariant: ["tabular-nums"],
    letterSpacing: 2,
    textAlign: "center",
  },
  copy: { marginTop: space.md },
  note: { ...font.footnote, marginTop: space.xs },
  close: { marginTop: space.lg },
});
