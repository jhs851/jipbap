import type { Ref } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type CredentialInputRowProps = {
  kind: "email" | "password" | "new-password" | "name";
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  editable?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  /** 키보드의 리턴 키: next(다음 칸), go(로그인), done(키보드 내림) */
  returnKeyType: "next" | "go" | "done";
  onSubmitEditing?: () => void;
  /** 비밀번호 보이기 단추 (31.5·31.8). shown이 참이면 글자가 보인다 */
  reveal?: { shown: boolean; onToggle: () => void };
  inputRef?: Ref<TextInputInstance>;
  testID?: string;
};

/**
 * 로그인 묶음의 글자 입력 칸 (design-v3 31.4·31.5·31.8, v2 1.7 "글자 입력 칸": 라벨 없이 안내 글자, 칸 하나가 입력 하나).
 * - 이메일: 이메일 키보드, 자동 대문자·고침 끔, 비밀번호 관리자의 아이디 채우기
 * - 비밀번호: 가려 보임, 비밀번호 관리자 채우기. 새 비밀번호는 iOS의 강한 비밀번호 제안(newPassword)
 * - 이름: 보통 키보드
 * 오류가 있으면 오른쪽 끝에 exclamationmark.circle.fill (v2 1.7). 보이기 단추는 그 앞, 누르는 영역 44.
 */
export function CredentialInputRow({
  kind,
  placeholder,
  value,
  onChangeText,
  editable = true,
  invalid = false,
  autoFocus = false,
  returnKeyType,
  onSubmitEditing,
  reveal,
  inputRef,
  testID,
}: CredentialInputRowProps) {
  const colors = useColors();
  const secret = kind === "password" || kind === "new-password";
  // 새 비밀번호 칸의 안내 글자는 글자 크기를 따라 커지지 않는다(시뮬레이터 AX5 캡처). 비었을 때 앱이 겹쳐 그린다 (31.5)
  const drawnPlaceholder = kind === "new-password" && value === "";
  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={placeholder}
          placeholder={drawnPlaceholder ? undefined : placeholder}
          placeholderTextColor={colors.inkMuted}
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          autoFocus={autoFocus}
          keyboardType={kind === "email" ? "email-address" : "default"}
          autoCapitalize={kind === "name" ? "sentences" : "none"}
          autoCorrect={kind === "name"}
          textContentType={
            kind === "email"
              ? "username"
              : kind === "password"
                ? "password"
                : kind === "new-password"
                  ? "newPassword"
                  : "name"
          }
          autoComplete={
            kind === "email"
              ? "email"
              : kind === "password"
                ? "current-password"
                : kind === "new-password"
                  ? "new-password"
                  : "name"
          }
          secureTextEntry={secret && reveal?.shown !== true}
          returnKeyType={returnKeyType}
          submitBehavior={returnKeyType === "next" ? "submit" : "blurAndSubmit"}
          onSubmitEditing={onSubmitEditing}
          testID={testID}
          style={[
            styles.input,
            drawnPlaceholder && styles.inputOverPlaceholder,
            { color: colors.ink },
          ]}
        />
        {drawnPlaceholder && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.placeholder, { color: colors.inkMuted }]}
          >
            {placeholder}
          </Text>
        )}
      </View>
      {reveal !== undefined && (
        <FadePressable
          accessibilityRole="button"
          accessibilityLabel={
            reveal.shown ? "비밀번호 가리기" : "비밀번호 보이기"
          }
          onPress={reveal.onToggle}
          style={styles.reveal}
        >
          <SfSymbol
            name={reveal.shown ? "eye" : "eye.slash"}
            size={size.iconButton}
            color={colors.inkMuted}
          />
        </FadePressable>
      )}
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          textStyle="body"
          color={colors.danger}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  field: { flex: 1, justifyContent: "center" },
  input: { ...font.body, paddingVertical: space.sm - space.xxs },
  // 겹쳐 그린 안내 글자가 칸 높이를 정한다 (큰 글자에서 줄을 바꾸면 칸이 높아진다). 입력 칸은 그 위를 덮는다
  placeholder: { ...font.body, paddingVertical: space.sm - space.xxs },
  inputOverPlaceholder: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  reveal: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
