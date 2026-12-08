import type { Ref } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

/** 입력칸은 1줄부터 5줄까지 늘고 그 뒤는 칸 안에서 스크롤한다 (16.2) */
const MAX_LINES = 5;

/** 첫 문장 입력칸의 VoiceOver 이름 */
const FIRST_INPUT_LABEL = "말로 시키기 입력";

type AssistantInputProps = {
  defaultValue: string;
  placeholder: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** 보낼 수 있는 글인가 (빈 글·4,000자 넘음이면 보내기를 누를 수 없다) */
  sendable: boolean;
  /** 기다리는 중: 보낸 글 그대로 읽기 전용(inkMuted), 보내기 자리에 처리 중 표시 (16.3) */
  waiting: boolean;
  /** 적용하는 중: 입력칸을 누를 수 없다 (16.8) */
  locked: boolean;
  inputRef: Ref<TextInputInstance>;
  /** VoiceOver 이름. 대화의 아래 막대 입력칸은 "이어서 말하기" (design-v3 45.11) */
  accessibilityLabel?: string;
  /** 최대 줄 수. 대화의 아래 막대는 글자 배율 1.5 이상이면 2 (design-v3 45.4) */
  maxLines?: number;
  testID?: string;
  /** 줄 바꿈 키(보내기) 뒤에 키보드를 내릴지. 대화는 되묻기에 바로 답하도록 남긴다 (design-v3 45.5) */
  keepKeyboardOnSend?: boolean;
};

/**
 * 대화 입력칸 (docs/design-v2.md 16.2): 여러 줄 글자 입력, 바탕 surfaceMuted, radius.control, 안쪽 12, body ink.
 * 칸 안 오른쪽 아래에 **보내기**. 키보드의 줄 바꿈 키도 보내기다 (줄 바꿈은 붙여 넣은 글에만).
 * 받아쓰기가 끊기지 않게 비제어 입력이다 (stack-v2 F.3 "폼": defaultValue + onChangeText).
 */
export function AssistantInput({
  defaultValue,
  placeholder,
  onChangeText,
  onSend,
  sendable,
  waiting,
  locked,
  inputRef,
  accessibilityLabel = FIRST_INPUT_LABEL,
  maxLines = MAX_LINES,
  testID = "assistant-input",
  keepKeyboardOnSend = false,
}: AssistantInputProps) {
  const colors = useColors();
  const scale = useWindowDimensions().fontScale;
  const editable = !waiting && !locked;
  const canPress = sendable && editable;
  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceMuted }]}>
      <TextInput
        // 기다림이 바뀔 때 새로 그린다. iOS 입력칸은 글자 색 스타일이 바뀌어도 이미 있는 글자의 색을 다시 칠하지 않는다
        // (react-native 0.88 RCTUITextView: 새로 칠 글자 속성만 바꾸고, 한글 키보드에서는 글이 같으면 글자 속성을 다시 넣지 않음).
        // ② 동의 뒤처럼 기다리는 중에 처음 그려진 입력칸은 결과가 와도 글자가 inkMuted로 남았다 (design-v3 50.15 fe 고칠 것 1)
        key={waiting ? "waiting" : "editable"}
        lineBreakStrategyIOS="hangul-word"
        ref={inputRef}
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        defaultValue={defaultValue}
        onChangeText={onChangeText}
        editable={editable}
        multiline
        returnKeyType="send"
        submitBehavior={keepKeyboardOnSend ? "submit" : "blurAndSubmit"}
        onSubmitEditing={() => {
          if (canPress) onSend();
        }}
        testID={testID}
        style={[
          styles.input,
          {
            color: waiting ? colors.inkMuted : colors.ink,
            maxHeight: font.body.lineHeight * scale * maxLines,
          },
        ]}
      />
      <View style={styles.send}>
        {waiting ? (
          <ActivityIndicator size="small" color={colors.inkMuted} />
        ) : (
          <FadePressable
            accessibilityRole="button"
            accessibilityLabel="보내기"
            accessibilityState={{ disabled: !canPress }}
            disabled={!canPress}
            onPress={onSend}
            testID="assistant-send"
            style={styles.sendButton}
          >
            <SfSymbol
              name="arrow.up.circle.fill"
              size={size.iconSend}
              color={canPress ? colors.accent : colors.inkDisabled}
            />
          </FadePressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.control,
    padding: space.sm,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.xs,
  },
  input: { ...font.body, flex: 1, paddingTop: 0, paddingBottom: 0 },
  send: {
    width: size.hit,
    height: size.hit,
    marginVertical: -(size.hit - font.body.lineHeight) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButton: {
    width: size.hit,
    height: size.hit,
    alignItems: "center",
    justifyContent: "center",
  },
});
