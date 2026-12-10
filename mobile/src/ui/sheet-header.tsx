import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type SheetHeaderProps = {
  title: string;
  /** 시트 스크롤이 맨 위(0)가 아니면 머리 아래 끝에 `line` 구분선 (33.2-1). 바로 나타나고 사라진다 */
  scrolled: boolean;
  /** 제목 줄 오른쪽 단추 (교체·남은 끼니 시트의 닫기, v2 2.8·design-v3 38.4). 있으면 제목 좌우에 같은 폭의 자리를 둔다 */
  trailing?: ReactNode;
  /** 제목 줄 왼쪽 단추 (앱 웹뷰 저장 화면의 쿠팡 화면 뒤로, design-v3 55.3). 있으면 오른쪽과 같은 폭의 자리 */
  leading?: ReactNode;
  /** 화면 테스트가 시트를 끄는 자리 (Maestro swipe from) */
  testID?: string;
};

/**
 * 앱이 그리는 시트 머리 (design-v3 33.2-1, 동의 시트·임시 비밀번호 시트 공통): 스크롤 밖 고정 영역,
 * 바탕 `surface` 불투명, 위 안쪽 8 + 제목 줄 최소 44, 제목 `headline` 가운데(좌우 16, 줄을 바꾼다, 배율 최대 1.35), 블러·그림자 없음.
 *
 * 시트 안 직접 자식으로 [이 머리, 스크롤] 둘만 둔다 (`collapsable={false}`로 납작해지지 않게).
 * 둘을 View로 감싸면 react-native-screens의 시트 스크롤 보정이 스크롤을 시트 맨 위로 늘려
 * 내용이 머리와 겹쳤다 (2026-12-02 F3 캡처, assistant-sheet.tsx의 주석과 같은 원인).
 */
export function SheetHeader({
  title,
  scrolled,
  trailing,
  leading,
  testID,
}: SheetHeaderProps) {
  const colors = useColors();
  const sided = trailing !== undefined || leading !== undefined;
  return (
    <View
      collapsable={false}
      testID={testID}
      style={[
        styles.header,
        {
          backgroundColor: colors.surface,
          borderBottomColor: scrolled ? colors.line : colors.surface,
        },
      ]}
    >
      <View style={[styles.titleRow, sided && styles.withSide]}>
        {sided && <View style={styles.side}>{leading}</View>}
        <Text
          lineBreakStrategyIOS="hangul-word"
          accessibilityRole="header"
          // 손쉬운 사용 크기에서 되풀이되는 이름표가 본문 자리를 먹지 않게 (33.2-1). 닫기 단추는 그대로
          maxFontSizeMultiplier={fontScale.sheetTitleMax}
          style={[
            styles.title,
            sided && styles.titleInRow,
            { color: colors.ink },
          ]}
        >
          {title}
        </Text>
        {sided && <View style={styles.side}>{trailing}</View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleRow: {
    minHeight: size.hit,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  // 단추가 있으면 제목 줄 좌우 안쪽은 단추 자리(44)가 맡는다
  withSide: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 0,
  },
  side: { width: size.hit, alignItems: "center", justifyContent: "center" },
  title: { ...font.headline, textAlign: "center" },
  titleInRow: { flex: 1 },
});
