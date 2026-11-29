import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { SkeletonBlock } from "../ui/skeleton-block";
import { TextButton } from "../ui/text-button";

/** 주 상태 줄의 높이 (2.2, 2.3). 1.15 토큰 목록에는 없는 값이다. */
const LINE_HEIGHT = 32;
/** 로딩 뼈대 크기 (2.10: 높이 20, 폭 160) */
const SKELETON = { height: 20, width: 160 } as const;

type WeekStatusLineProps = {
  /** 불러오는 중이면 null */
  text: string | null;
  /** 과거 주: 맨 앞 자물쇠 */
  past: boolean;
  /** 이번 주가 아니면 오른쪽 끝에 "이번 주로" */
  onGoToThisWeek: (() => void) | null;
};

/**
 * 주 상태 줄 (docs/design-v2.md 2.3): `{주 라벨} · {초안 | 확정됨 | 식단 없음}`, 과거 주는 자물쇠와 `· 보기 전용`.
 * 이번 주면 가운데 정렬, 아니면 왼쪽 정렬 + "이번 주로". 두 경우 모두 높이 32.
 */
export function WeekStatusLine({
  text,
  past,
  onGoToThisWeek,
}: WeekStatusLineProps) {
  const colors = useColors();
  if (text === null) {
    return (
      <View style={[styles.line, styles.centered]}>
        <SkeletonBlock width={SKELETON.width} height={SKELETON.height} />
      </View>
    );
  }
  const centered = onGoToThisWeek === null;
  return (
    <View style={[styles.line, centered && styles.centered]}>
      <View
        style={[styles.label, centered && styles.centered]}
        accessible
        accessibilityLabel={text.replaceAll(" · ", ", ")}
      >
        {past && (
          <SfSymbol
            name="lock.fill"
            size={font.subheadline.fontSize}
            color={colors.inkMuted}
          />
        )}
        <Text style={[styles.text, { color: colors.inkMuted }]}>{text}</Text>
      </View>
      {onGoToThisWeek !== null && (
        <TextButton
          label="이번 주로"
          onPress={onGoToThisWeek}
          verticalHitSlop={(size.hit - LINE_HEIGHT) / 2}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    minHeight: LINE_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  centered: { justifyContent: "center" },
  label: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
  },
  text: { ...font.subheadline, flexShrink: 1 },
});
