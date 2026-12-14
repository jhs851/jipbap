import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { OPEN_SETTINGS, UNDO } from "./photo-fill-messages";
import type { PhotoNotice } from "./photo-fill-state";

type PhotoFillNoticesProps = {
  notices: readonly PhotoNotice[];
  onUndo: () => void;
  onOpenSettings: () => void;
};

/**
 * 사진으로 채우기 칸 바로 아래의 결과·실패 알림 줄 (docs/design-v3/30-photo-nutrition.md 60.4·60.5·60.8):
 * 1.11 알림 줄, 좌우 16·위아래 8·줄 사이 4. 읽은 값은 그 줄 아래 4의 footnote inkMuted.
 * 되돌리기는 오른쪽 끝, 아이폰 설정 열기는 문장 아래 4 (큰 글자면 둘 다 아래, NoticeLine).
 * 줄마다 나올 때 VoiceOver가 차례로 한 번 읽는다 (60.4).
 */
export function PhotoFillNotices({
  notices,
  onUndo,
  onOpenSettings,
}: PhotoFillNoticesProps) {
  const colors = useColors();
  return (
    <View style={styles.lines}>
      {notices.map((notice) => (
        <View key={notice.key} style={styles.notice}>
          <NoticeLine
            kind={notice.kind}
            text={notice.text}
            keepUnits
            action={
              notice.action === "undo"
                ? { label: UNDO, onPress: onUndo }
                : notice.action === "settings"
                  ? { label: OPEN_SETTINGS, onPress: onOpenSettings }
                  : undefined
            }
            actionBelow={notice.action === "settings"}
          />
          {notice.detail !== undefined && (
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.detail, { color: colors.inkMuted }]}
            >
              {notice.detail}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
  notice: { gap: space.xxs },
  detail: { ...font.footnote },
});
