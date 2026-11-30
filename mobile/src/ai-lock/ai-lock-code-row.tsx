import type { Ref } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { TextButton } from "../ui/text-button";
import { CODE_PLACEHOLDER, UNLOCK, UNLOCKING } from "./ai-lock-messages";

type AiLockCodeRowProps = {
  code: string;
  onChangeCode: (code: string) => void;
  onUnlock: () => void;
  unlocking: boolean;
  invalid: boolean;
  inputRef: Ref<TextInputInstance>;
};

/**
 * 코드 입력 칸 (docs/design-v2.md 14.3): 칸 전체가 가려 보이는 글자 입력(안내 글자 `잠금 코드`), 오른쪽 끝 글자 버튼 **풀기**
 * (`body` 600 accent, 폭은 "푸는 중…" 폭). 칸이 비었으면(빈칸뿐 포함) 풀기를 누를 수 없다.
 * 자동 대문자·자동 고침 끔, 비밀번호 관리자 채우기 받음, 보이기 단추 없음, 키보드의 완료 키 = 풀기.
 * 푸는 동안 입력 칸은 누를 수 없고(눌러도 글이 바뀌지 않는다) 단추는 처리 중 표시 + **푸는 중…**이다.
 */
export function AiLockCodeRow({
  code,
  onChangeCode,
  onUnlock,
  unlocking,
  invalid,
  inputRef,
}: AiLockCodeRowProps) {
  const colors = useColors();
  const empty = code.trim() === "";
  return (
    <View style={[styles.row, unlocking && styles.locked]}>
      <TextInput
        ref={inputRef}
        accessibilityLabel={CODE_PLACEHOLDER}
        placeholder={CODE_PLACEHOLDER}
        placeholderTextColor={colors.inkMuted}
        value={code}
        // 푸는 동안 입력을 받지 않는다. editable을 끄면 iOS가 칸에서 커서를 빼서(틀림 뒤 "커서는 칸에 남는다", 14.3)
        // 칸은 그대로 두고 바뀐 글을 받지 않는다
        onChangeText={(next) => {
          if (!unlocking) onChangeCode(next);
        }}
        accessibilityState={{ disabled: unlocking }}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={() => {
          if (!empty && !unlocking) onUnlock();
        }}
        testID="ai-lock-code"
        style={[styles.input, { color: colors.ink }]}
      />
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          textStyle="body"
          color={colors.danger}
        />
      )}
      <View style={styles.button}>
        {unlocking && (
          <ActivityIndicator size="small" color={colors.inkMuted} />
        )}
        <TextButton
          label={unlocking ? UNLOCKING : UNLOCK}
          onPress={onUnlock}
          textStyle="body"
          disabled={empty || unlocking}
          widthOf={UNLOCKING}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: space.md,
    paddingRight: space.md,
  },
  input: { ...font.body, flex: 1, paddingVertical: space.sm - space.xxs },
  button: { flexDirection: "row", alignItems: "center", gap: space.xs },
  locked: { pointerEvents: "none" },
});
