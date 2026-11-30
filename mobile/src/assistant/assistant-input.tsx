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

/**
 * 보내기 단추의 아이콘 크기 (docs/design-v2.md 16.2 "arrow.up.circle.fill 28"). 1.15 토큰 목록에 없는 값이라
 * 명세의 숫자를 이 자리에만 둔다 (보고에 적었다).
 */
const SEND_ICON = 28;
/** 입력칸은 1줄부터 5줄까지 늘고 그 뒤는 칸 안에서 스크롤한다 (16.2) */
const MAX_LINES = 5;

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
}: AssistantInputProps) {
  const colors = useColors();
  const scale = useWindowDimensions().fontScale;
  const editable = !waiting && !locked;
  const canPress = sendable && editable;
  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceMuted }]}>
      <TextInput
        ref={inputRef}
        accessibilityLabel="말로 시키기 입력"
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        defaultValue={defaultValue}
        onChangeText={onChangeText}
        editable={editable}
        multiline
        returnKeyType="send"
        submitBehavior="blurAndSubmit"
        onSubmitEditing={() => {
          if (canPress) onSend();
        }}
        testID="assistant-input"
        style={[
          styles.input,
          {
            color: waiting ? colors.inkMuted : colors.ink,
            maxHeight: font.body.lineHeight * scale * MAX_LINES,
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
              size={SEND_ICON}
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
