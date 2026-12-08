import { useRef, useState } from "react";
import { StyleSheet, Text, type TextInputInstance, View } from "react-native";
import { font, haptic, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { TextButton } from "../ui/text-button";
import { useAuth } from "./auth-context";
import {
  CHANGE_PASSWORD_FAILED,
  NEW_PASSWORD_INTRO,
  NEW_PASSWORD_SAME,
  OFFLINE_CHANGE_PASSWORD,
  TEMPORARY_PASSWORD_EXPIRED,
  TEMPORARY_PASSWORD_REQUIRED,
  TEMPORARY_PASSWORD_WRONG,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";
import { changePassword } from "./change-password";
import { CredentialInputRow } from "./credential-input-row";
import { newPasswordError } from "./password-rules";
import { SignInToolbar } from "./sign-in-toolbar";
import { takeTypedPassword } from "./typed-password-memory";

/**
 * 새 비밀번호 정하기 (docs/design-v3/01-account-entry.md 31.8): 임시 비밀번호로 로그인했을 때.
 * 로그인 묶음 안의 화면이고 뒤로 버튼은 없다. 오른쪽 위 막대 강조 단추 바꾸기, 아래 글자 버튼 로그아웃.
 * 앱이 먼저 검사하고(비었음, 8~128자, 임시와 같음) 걸리면 보내지 않는다. 바꾸면 다른 기기의 로그인은 끝난다.
 */
export function NewPasswordScreen() {
  const colors = useColors();
  const { refreshMe, signOut } = useAuth();
  const [current, setCurrent] = useState(takeTypedPassword);
  const [next, setNext] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const currentRef = useRef<TextInputInstance>(null);
  const nextRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (busy) return;
    const found = {
      current: current === "" ? TEMPORARY_PASSWORD_REQUIRED : undefined,
      next:
        newPasswordError(next) ??
        (next !== "" && next === current ? NEW_PASSWORD_SAME : undefined),
    };
    setErrors(found);
    setFailure(null);
    if (found.current !== undefined || found.next !== undefined) {
      haptic.error();
      (found.current !== undefined ? currentRef : nextRef).current?.focus();
      return;
    }
    setBusy(true);
    const result = await changePassword(current, next);
    if (result === "success") {
      haptic.success();
      await refreshMe();
      setBusy(false);
      return;
    }
    setBusy(false);
    haptic.error();
    if (result === "wrong-current") {
      setErrors({ current: TEMPORARY_PASSWORD_WRONG });
      setCurrent("");
      currentRef.current?.focus();
    } else if (result === "unauthenticated") {
      await signOut({ kind: "failure", text: TEMPORARY_PASSWORD_EXPIRED });
    } else {
      setFailure(
        result === "offline" ? OFFLINE_CHANGE_PASSWORD : CHANGE_PASSWORD_FAILED,
      );
    }
  }

  return (
    <>
      <SignInToolbar
        label="바꾸기"
        busyLabel="바꾸는 중"
        busy={busy}
        disabled={false}
        onPress={submit}
      />
      <AuthScroll testID="new-password-screen">
        {failure !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="failure" text={failure} />
          </View>
        )}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.intro, { color: colors.inkMuted }]}
        >
          {NEW_PASSWORD_INTRO}
        </Text>
        <FormGroup footer="바꾸면 다른 기기의 로그인은 끝납니다.">
          <CredentialInputRow
            kind="password"
            placeholder="임시 비밀번호"
            value={current}
            onChangeText={(value) => {
              setCurrent(value);
              setErrors((old) => ({ ...old, current: undefined }));
            }}
            editable={!busy}
            invalid={errors.current !== undefined}
            returnKeyType="next"
            onSubmitEditing={() => nextRef.current?.focus()}
            inputRef={currentRef}
          />
          {errors.current !== undefined && (
            <FormFieldError message={errors.current} />
          )}
          <CredentialInputRow
            kind="new-password"
            placeholder="새 비밀번호 (8자 이상)"
            value={next}
            onChangeText={(value) => {
              setNext(value);
              setErrors((old) => ({ ...old, next: undefined }));
            }}
            editable={!busy}
            invalid={errors.next !== undefined}
            returnKeyType="done"
            reveal={{ shown, onToggle: () => setShown((value) => !value) }}
            inputRef={nextRef}
          />
          {errors.next !== undefined && (
            <FormFieldError message={errors.next} />
          )}
        </FormGroup>
        <View style={styles.signOut}>
          <TextButton
            label="로그아웃"
            disabled={busy}
            onPress={() => void signOut()}
          />
        </View>
      </AuthScroll>
    </>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
  intro: { ...font.body, paddingHorizontal: space.md, paddingTop: space.md },
  signOut: { alignItems: "center", marginTop: space.lg },
});
