import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, ratio, size, space } from "../theme/tokens";
import { CartRunBottomPanel } from "./cart-run-bottom-panel";
import { CoupangSaveBarButton } from "./coupang-save-bar-button";
import { CoupangSaveBarText } from "./coupang-save-bar-text";
import { CoupangSaveMenu } from "./coupang-save-menu";
import type { SaveBar } from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";

type CoupangSaveBarProps = {
  bar: SaveBar;
  onAmount?: (mode: "save" | "fix") => void;
  onReload?: () => void;
  onRemove?: () => void;
  /** 키보드가 올라와 막대가 그 위에 붙어 있다 — 아래 안전 영역을 비우지 않는다(55.3) */
  keyboardShown?: boolean;
};

/**
 * 저장 화면 둘러보기의 아래 판 — 한 줄 막대 (design-v3 55.14-3 안 A). 안쪽 위아래 8, 왼쪽 글 덩어리 · 사이 최소 12 · 오른쪽 단추 하나.
 * 높이는 모든 상태에서 같다(상태가 바뀌어도 웹뷰가 흔들리지 않게, 움직임 없음, 55.3): 막대 줄 최소 높이 =
 * max(44, 가장 높은 글 덩어리 = 라벨 footnote + 이름 subheadline 두 줄의 줄 높이 × 배율) + 위아래 8 (qa BUG-RA-4).
 * 글자 배율 1.5 이상이면 글 덩어리 → 8 → 단추로 쌓고, 창 높이 × ratio.saveBarMax를 넘으면 막대 안에서 스크롤한다.
 */
export function CoupangSaveBar({
  bar,
  onAmount,
  onReload,
  onRemove,
  keyboardShown = false,
}: CoupangSaveBarProps) {
  const { height, fontScale: scale } = useWindowDimensions();
  const stacked = scale >= fontScale.stackAt;
  // 쌓으면 상태마다 높이가 달라도 받아들인다(55.8) — 최소 높이는 단추 hit만
  const rowMinHeight = stacked
    ? size.hit
    : Math.max(
        size.hit,
        (font.footnote.lineHeight + font.subheadline.lineHeight) * scale,
      );
  const { action } = bar;

  return (
    <CartRunBottomPanel padding="slim" aboveKeyboard={keyboardShown}>
      <ScrollView
        testID="coupang-save-bar"
        style={{ maxHeight: height * ratio.saveBarMax }}
        bounces={false}
      >
        <View
          testID="coupang-save-bar-row"
          style={[
            styles.row,
            { minHeight: rowMinHeight },
            stacked && styles.stacked,
          ]}
        >
          <View style={!stacked && styles.text}>
            <CoupangSaveBarText content={bar.content} stacked={stacked} />
          </View>
          {(action?.kind === "save" || action?.kind === "change") && (
            <CoupangSaveBarButton
              label={
                action.kind === "save"
                  ? COUPANG_SAVE_TEXT.saveThis
                  : COUPANG_SAVE_TEXT.changeThis
              }
              tone="primary"
              wide={stacked}
              onPress={() => onAmount?.("save")}
            />
          )}
          {action?.kind === "reload" && (
            <CoupangSaveBarButton
              label={COUPANG_SAVE_TEXT.reload}
              tone="secondary"
              wide={stacked}
              onPress={() => onReload?.()}
            />
          )}
          {action?.kind === "menu" && (
            <View style={stacked && styles.menuStacked}>
              <CoupangSaveMenu
                fix={action.fix}
                onFix={() => onAmount?.("fix")}
                onRemove={() => onRemove?.()}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </CartRunBottomPanel>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  stacked: { flexDirection: "column", alignItems: "stretch", gap: space.xs },
  text: { flex: 1 },
  menuStacked: { alignSelf: "flex-start" },
});
