import { Stack } from "expo-router";
import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  StyleSheet,
  type TextInputInstance,
  View,
} from "react-native";
import { haptic, space } from "../theme/tokens";
import { FormFieldError } from "../ui/form-field-error";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { TextButton } from "../ui/text-button";
import { ValueRow } from "../ui/value-row";
import {
  type ApplicationDraft,
  type ApplicationErrors,
  type ApplicationField,
  checkApplicationDraft,
  firstErrorField,
} from "./application-rules";
import { useAuth } from "./auth-context";
import {
  APPLY_EMAIL_IN_USE,
  APPLY_FAILED,
  APPLY_NAME_FOOTER,
  APPLY_NAME_PLACEHOLDER,
  OFFLINE,
  POLICY_OPEN_FAILED,
  PROVIDER_LABELS,
  tooManyAttempts,
} from "./auth-messages";
import { AuthScroll } from "./auth-scroll";
import { ConfirmCheckRow } from "./confirm-check-row";
import { CredentialInputRow } from "./credential-input-row";
import { displayEmail } from "./login-method-label";
import { openPrivacyPolicy } from "./open-privacy-policy";
import { PolicyLinkRow } from "./policy-link-row";
import { SignInToolbar } from "./sign-in-toolbar";
import {
  type SubmitResult,
  submitEmailApplication,
  submitSocialApplication,
} from "./submit-application";

type ApplicationScreenProps = { mode: "email" | "social" };

/**
 * 신청서 (docs/design-v3/01-account-entry.md 31.5). 이메일 신청(로그인 첫 화면에서 밀어 들어옴)과
 * Apple·Google 신청(로그인했는데 신청서 전, 로그인 묶음의 첫 화면)이 같은 화면을 쓴다.
 * - 신청 단추는 늘 누를 수 있다. 누르면 앱이 먼저 검사하고 걸린 칸을 모두 한꺼번에 띄운 뒤 서버에 보내지 않는다.
 *   VoiceOver 포커스와 스크롤은 첫 번째 걸린 칸으로. 걸린 칸을 고치면 그 칸의 오류는 바로 사라진다 (F3-04 1번).
 * - 보내는 동안 입력·확인 칸·뒤로·다른 방법으로 로그인을 누를 수 없다. 실패하면 입력은 모두 남는다 (비밀번호 포함).
 * - 입력값은 앱 메모리에만 있다 (다시 나타남·처리방침에 다녀옴에도 남고, 앱을 닫으면 사라진다, F3-04 7번).
 */
export function ApplicationScreen({ mode }: ApplicationScreenProps) {
  const { session, refreshMe, signOut } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  const [draft, setDraft] = useState<ApplicationDraft>(() => ({
    email: "",
    password: "",
    name: mode === "social" ? (me?.name ?? "") : "",
    age14: false,
    terms: false,
  }));
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef(new Map<string, number>());
  const inputs = {
    email: useRef<TextInputInstance>(null),
    password: useRef<TextInputInstance>(null),
    name: useRef<TextInputInstance>(null),
  };
  const checks = {
    age14: useRef<HostInstance>(null),
    terms: useRef<HostInstance>(null),
  };

  function change(patch: Partial<ApplicationDraft>, field: ApplicationField) {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function focusField(field: ApplicationField) {
    const section =
      field === "email" || field === "password"
        ? "credentials"
        : field === "name"
          ? "name"
          : "confirm";
    const y = sectionY.current.get(section);
    if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: true });
    if (field === "email" || field === "password" || field === "name") {
      inputs[field].current?.focus();
    } else {
      const check = checks[field].current;
      if (check !== null)
        AccessibilityInfo.sendAccessibilityEvent(check, "focus");
    }
  }

  function showErrors(found: ApplicationErrors) {
    setErrors(found);
    haptic.error();
    const first = firstErrorField(found);
    if (first !== null) focusField(first);
  }

  async function submit() {
    if (busy) return;
    setFailure(null);
    const found = checkApplicationDraft(draft, mode === "email");
    if (firstErrorField(found) !== null) {
      showErrors(found);
      return;
    }
    setBusy(true);
    const result =
      mode === "email"
        ? await submitEmailApplication(draft)
        : await submitSocialApplication(draft);
    await handleResult(result);
    setBusy(false);
  }

  async function handleResult(result: SubmitResult) {
    switch (result.kind) {
      case "success":
        haptic.success();
        await refreshMe();
        return;
      case "already-applied":
        await refreshMe();
        return;
      case "field-errors":
        if (result.outdatedTerms)
          setDraft((current) => ({ ...current, terms: false }));
        showErrors(result.errors);
        return;
      case "email-in-use":
        showErrors({ email: APPLY_EMAIL_IN_USE });
        return;
      case "too-many":
        haptic.error();
        setFailure(tooManyAttempts(result.retryAfterSeconds, "신청"));
        return;
      case "offline":
        haptic.error();
        setFailure(OFFLINE);
        return;
      case "failed":
        haptic.error();
        setFailure(APPLY_FAILED);
        // Apple·Google 신청은 서버에 이미 들어갔을 수 있어 조용히 다시 읽는다 (v2 1.17)
        if (mode === "social") await refreshMe();
        return;
    }
  }

  async function showPolicy() {
    if (!(await openPrivacyPolicy())) {
      haptic.error();
      setFailure(POLICY_OPEN_FAILED);
    }
  }

  const layout = (key: string) => (event: LayoutChangeEvent) =>
    sectionY.current.set(key, event.nativeEvent.layout.y);
  const provider = me?.providers.includes("apple")
    ? "apple"
    : me?.providers.includes("google")
      ? "google"
      : null;

  return (
    <>
      {/* 보내는 동안 뒤로 가기·가장자리 쓸기를 막는다 (이메일 신청은 성공해야 세션이 생겨 결과를 보일 곳이 없다) */}
      <Stack.Screen
        options={{
          gestureEnabled: !busy,
          headerBackVisible: !busy && mode === "email",
        }}
      />
      <SignInToolbar
        label="신청"
        busyLabel="신청하는 중"
        busy={busy}
        disabled={false}
        onPress={submit}
      />
      <AuthScroll testID="application-screen" scrollRef={scrollRef}>
        {failure !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="failure" text={failure} />
          </View>
        )}
        <View onLayout={layout("credentials")}>
          {mode === "email" ? (
            <FormGroup
              header="로그인 정보"
              footer="가입 메일은 보내지 않습니다. 이 이메일과 비밀번호로 로그인합니다."
            >
              <CredentialInputRow
                kind="email"
                placeholder="이메일"
                value={draft.email}
                onChangeText={(email) => change({ email }, "email")}
                editable={!busy}
                invalid={errors.email !== undefined}
                returnKeyType="next"
                onSubmitEditing={() => inputs.password.current?.focus()}
                inputRef={inputs.email}
                testID="apply-email"
              />
              {errors.email !== undefined && (
                <FormFieldError message={errors.email} />
              )}
              <CredentialInputRow
                kind="new-password"
                placeholder="비밀번호 (8자 이상)"
                value={draft.password}
                onChangeText={(password) => change({ password }, "password")}
                editable={!busy}
                invalid={errors.password !== undefined}
                returnKeyType="next"
                onSubmitEditing={() => inputs.name.current?.focus()}
                reveal={{
                  shown: showPassword,
                  onToggle: () => setShowPassword((value) => !value),
                }}
                inputRef={inputs.password}
                testID="apply-password"
              />
              {errors.password !== undefined && (
                <FormFieldError message={errors.password} />
              )}
            </FormGroup>
          ) : (
            <FormGroup header="로그인 정보" footer="이 계정으로 로그인합니다.">
              <ValueRow
                label={
                  provider === null
                    ? "계정"
                    : `${PROVIDER_LABELS[provider]} 계정`
                }
                value={displayEmail(me?.email ?? "")}
              />
            </FormGroup>
          )}
        </View>
        <View onLayout={layout("name")}>
          <FormGroup header="이름" footer={APPLY_NAME_FOOTER}>
            <CredentialInputRow
              kind="name"
              placeholder={APPLY_NAME_PLACEHOLDER}
              value={draft.name}
              onChangeText={(name) => change({ name }, "name")}
              editable={!busy}
              invalid={errors.name !== undefined}
              returnKeyType="done"
              inputRef={inputs.name}
              testID="apply-name"
            />
            {errors.name !== undefined && (
              <FormFieldError message={errors.name} />
            )}
          </FormGroup>
        </View>
        <View onLayout={layout("confirm")}>
          <FormGroup header="확인" footer="만 14세 미만은 신청할 수 없습니다.">
            <ConfirmCheckRow
              ref={checks.age14}
              label="만 14세 이상입니다"
              checked={draft.age14}
              disabled={busy}
              invalid={errors.age14 !== undefined}
              onToggle={() => change({ age14: !draft.age14 }, "age14")}
            />
            {errors.age14 !== undefined && (
              <FormFieldError message={errors.age14} />
            )}
            <ConfirmCheckRow
              ref={checks.terms}
              label="처리방침을 읽었고 가입에 동의합니다"
              checked={draft.terms}
              disabled={busy}
              invalid={errors.terms !== undefined}
              onToggle={() => change({ terms: !draft.terms }, "terms")}
            />
            {errors.terms !== undefined && (
              <FormFieldError message={errors.terms} />
            )}
            <PolicyLinkRow onPress={showPolicy} disabled={busy} />
          </FormGroup>
        </View>
        {mode === "social" && (
          <View style={styles.other}>
            <TextButton
              label="다른 방법으로 로그인"
              disabled={busy}
              onPress={() => void signOut()}
            />
          </View>
        )}
      </AuthScroll>
    </>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
  other: { alignItems: "center", marginTop: space.lg },
});
