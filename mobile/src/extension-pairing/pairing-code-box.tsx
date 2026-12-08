import { StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SkeletonBlock } from "../ui/skeleton-block";
import {
  groupedCode,
  isSoon,
  remainingText,
  remainingVoice,
  spelledCode,
} from "./pairing-countdown";
import {
  PAIRING_CODE_LABEL,
  PAIRING_EXPIRED_BODY,
  PAIRING_EXPIRED_TITLE,
  PAIRING_NO_CODE,
} from "./pairing-messages";

export type CodeBoxState =
  /** 받는 중: 코드·시간 자리는 뼈대 */
  | { kind: "loading" }
  | { kind: "code"; code: string; seconds: number }
  /** 0:00이 됨. 끝난 코드는 보이지 않는다 */
  | { kind: "expired" }
  /** 받지 못했고 받아 둔 코드도 없다 */
  | { kind: "none" };

type Props = { state: CodeBoxState };

/**
 * 코드 상자 (design-v3 35.2 2번): 바탕 surface, radius.control, 안쪽 24, 가운데 정렬.
 * **연결 코드** → 8 → 코드(title2, 네 자리마다 띄움, 글자 사이 2) → 8 → 남은 시간(subheadline, 1분 이하 warn + "곧 끝남 ·").
 * VoiceOver는 상자 전체를 한 번 읽는다 ("연결 코드, 4 8 2 1 0 9 3 7, 9분 41초 남음").
 */
export function PairingCodeBox({ state }: Props) {
  const colors = useColors();
  const label =
    state.kind === "code"
      ? `${PAIRING_CODE_LABEL}, ${spelledCode(state.code)}, ${remainingVoice(state.seconds)}`
      : state.kind === "expired"
        ? `${PAIRING_CODE_LABEL}, ${PAIRING_EXPIRED_TITLE}, ${PAIRING_EXPIRED_BODY}`
        : state.kind === "none"
          ? `${PAIRING_CODE_LABEL}, ${PAIRING_NO_CODE}`
          : `${PAIRING_CODE_LABEL}, 받는 중`;
  return (
    <View
      accessible
      accessibilityLabel={label}
      testID="pairing-code-box"
      style={[styles.box, { backgroundColor: colors.surface }]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.caption, { color: colors.inkMuted }]}
      >
        {PAIRING_CODE_LABEL}
      </Text>
      {state.kind === "loading" && (
        <>
          <SkeletonBlock
            width={160}
            height={font.title2.lineHeight}
            borderRadius={radius.control}
          />
          <SkeletonBlock
            width={80}
            height={font.subheadline.lineHeight}
            borderRadius={radius.control}
          />
        </>
      )}
      {state.kind === "code" && (
        <>
          {/* 길게 눌러 선택할 수 있다 */}
          <Text
            lineBreakStrategyIOS="hangul-word"
            selectable
            style={[styles.code, { color: colors.ink }]}
          >
            {groupedCode(state.code)}
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.time,
              { color: isSoon(state.seconds) ? colors.warn : colors.inkMuted },
            ]}
          >
            {remainingText(state.seconds)}
          </Text>
        </>
      )}
      {state.kind === "expired" && (
        <>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.expired, { color: colors.inkMuted }]}
          >
            {PAIRING_EXPIRED_TITLE}
          </Text>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.time, { color: colors.inkMuted }]}
          >
            {PAIRING_EXPIRED_BODY}
          </Text>
        </>
      )}
      {state.kind === "none" && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.time, { color: colors.inkMuted }]}
        >
          {PAIRING_NO_CODE}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.control,
    padding: space.lg,
    alignItems: "center",
    gap: space.xs,
  },
  caption: { ...font.footnote, textAlign: "center" },
  code: {
    ...font.title2,
    fontVariant: ["tabular-nums"],
    letterSpacing: space.xxxs,
    textAlign: "center",
  },
  time: {
    ...font.subheadline,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  expired: { ...font.headline, textAlign: "center" },
});
