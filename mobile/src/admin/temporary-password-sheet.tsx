import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { font, haptic, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { nativeAvailability } from "../ui/native-availability";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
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
 * 임시 비밀번호 시트 (design-v3 32.4 3번): 크게 한 단계, 닫기 단추 없음, 쓸어 닫기 막음(화면 설정).
 * 비밀번호는 메모리에만 있고 **닫기**를 누르면 버린다. 복사는 붙여 넣기 판(그 네이티브가 든 빌드에서만 단추가 보인다).
 */
export function TemporaryPasswordSheet() {
  const colors = useColors();
  const [issued] = useState(readIssuedPassword);
  const [copied, setCopied] = useState(false);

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
    <View
      testID="temporary-password-sheet"
      style={[styles.sheet, { backgroundColor: colors.surface }]}
    >
      <Text
        accessibilityRole="header"
        style={[styles.header, { color: colors.ink }]}
      >
        {TEMPORARY_PASSWORD_SHEET_TITLE}
      </Text>
      <ScrollView contentContainerStyle={styles.content}>
        {issued !== null && (
          <>
            <Text style={[styles.body, { color: colors.ink }]}>
              {temporaryPasswordBody(issued.name, issued.until)}
            </Text>
            <View style={[styles.box, { backgroundColor: colors.canvas }]}>
              <Text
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
                  label={copied ? `✓ ${COPIED}` : COPY}
                  onPress={() => void copy()}
                />
              </View>
            )}
            <Text style={[styles.note, { color: colors.inkMuted }]}>
              {TEMPORARY_PASSWORD_NOTE}
            </Text>
          </>
        )}
        <View style={styles.close}>
          <PrimaryButton label="닫기" onPress={close} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  header: {
    ...font.headline,
    textAlign: "center",
    paddingTop: space.md,
    paddingHorizontal: space.md,
  },
  content: { padding: space.md, paddingTop: space.lg },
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
