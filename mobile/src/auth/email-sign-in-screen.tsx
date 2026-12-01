import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, StyleSheet, type TextInputInstance, View } from "react-native";
import { haptic, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { nativeAvailability } from "../ui/native-availability";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { TextButton } from "../ui/text-button";
import { type EmailSignInResult, useAuth } from "./auth-context";
import {
  CONTACT_COPIED,
  contactEmail,
  FORGOT_TITLE,
  forgotBody,
  INVALID_CREDENTIALS,
  OFFLINE,
  SIGN_IN_FAILED,
  TEMPORARY_PASSWORD_EXPIRED,
  tooManyAttempts,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";
import { CredentialInputRow } from "./credential-input-row";
import { SignInToolbar } from "./sign-in-toolbar";

type Notice = { kind: NoticeKind; text: string };

function failureText(result: Exclude<EmailSignInResult, { kind: "success" }>) {
  switch (result.kind) {
    case "invalid":
      return INVALID_CREDENTIALS;
    case "temporary-expired":
      return TEMPORARY_PASSWORD_EXPIRED;
    case "too-many":
      return tooManyAttempts(result.retryAfterSeconds, "로그인 시도");
    case "offline":
      return OFFLINE;
    case "failed":
      return SIGN_IN_FAILED;
  }
}

/**
 * 이메일로 로그인 (docs/design-v3/01-account-entry.md 31.4). 밀어 들어온 화면, 오른쪽 위 막대 강조 단추 로그인.
 * - 두 칸 중 하나라도 비었거나 공백뿐이면 로그인을 누를 수 없다. 이메일 형식은 여기서 검사하지 않는다.
 * - 로그인 단추는 막대에 있어 키보드에 가려지지 않고, 비밀번호 칸의 리턴 키(이동)로도 로그인한다 (F3-01 7번).
 * - 결과 문구는 막대 아래 알림 줄. 틀림이면 비밀번호 칸을 비우고 커서를 둔다. 오프라인은 "틀림"과 다른 문구다 (F3-01 3번).
 * - 성공하면 /api/me로 상태를 읽고 그 묶음으로 바뀐다 (31.2).
 */
export function EmailSignInScreen() {
  const { signInWithEmail } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const ready = email.trim() !== "" && password.trim() !== "";

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setNotice(null);
    const result = await signInWithEmail(email, password);
    setBusy(false);
    if (result.kind === "success") return;
    haptic.error();
    setNotice({ kind: "failure", text: failureText(result) });
    if (result.kind === "invalid" || result.kind === "temporary-expired") {
      setPassword("");
      passwordRef.current?.focus();
    }
  }

  function forgot() {
    const address = contactEmail();
    const canCopy = address !== null && nativeAvailability.clipboard;
    Alert.alert(FORGOT_TITLE, forgotBody(address ?? "문의 이메일"), [
      { text: "닫기", style: "cancel" },
      ...(canCopy
        ? [
            {
              text: "주소 복사",
              onPress: async () => {
                const Clipboard =
                  require("expo-clipboard") as typeof import("expo-clipboard");
                await Clipboard.setStringAsync(address);
                haptic.success();
                setNotice({ kind: "done", text: CONTACT_COPIED });
              },
            },
          ]
        : []),
    ]);
  }

  return (
    <>
      <SignInToolbar
        label="로그인"
        busyLabel="로그인하는 중"
        busy={busy}
        disabled={!ready}
        onPress={submit}
      />
      <AuthScroll testID="email-sign-in-screen">
        {notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind={notice.kind} text={notice.text} />
          </View>
        )}
        <FormGroup>
          <CredentialInputRow
            kind="email"
            placeholder="이메일"
            value={email}
            onChangeText={setEmail}
            editable={!busy}
            autoFocus
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            testID="sign-in-email"
          />
          <CredentialInputRow
            kind="password"
            placeholder="비밀번호"
            value={password}
            onChangeText={setPassword}
            editable={!busy}
            returnKeyType="go"
            onSubmitEditing={submit}
            inputRef={passwordRef}
            testID="sign-in-password"
          />
        </FormGroup>
        <View style={styles.links}>
          <TextButton
            label="비밀번호를 잊었어요"
            disabled={busy}
            onPress={forgot}
          />
          <TextButton
            label="처음이면 이메일로 신청하기"
            disabled={busy}
            onPress={() => router.replace("/apply")}
          />
        </View>
      </AuthScroll>
    </>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
  // 좌우 16 안쪽 (큰 글자에서 줄을 바꿔도 화면 가장자리에 붙지 않게, 31.4)
  links: {
    alignItems: "center",
    marginTop: space.lg,
    paddingHorizontal: space.md,
  },
});
