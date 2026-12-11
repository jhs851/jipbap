import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { fontScale, ratio, size, space } from "../theme/tokens";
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
};

/**
 * 저장 화면 둘러보기의 아래 판 — 한 줄 막대 (design-v3 55.14-3 안 A). 안쪽 위아래 8, 왼쪽 글 덩어리 · 사이 최소 12 · 오른쪽 단추 하나.
 * 높이는 모든 상태에서 최소 44 + 위아래 8로 같다(상태가 바뀌어도 웹뷰가 흔들리지 않게, 움직임 없음).
 * 글자 배율 1.5 이상이면 글 덩어리 → 8 → 단추로 쌓고, 창 높이 × ratio.saveBarMax를 넘으면 막대 안에서 스크롤한다.
 */
export function CoupangSaveBar({
  bar,
  onAmount,
  onReload,
  onRemove,
}: CoupangSaveBarProps) {
  const { height, fontScale: scale } = useWindowDimensions();
  const stacked = scale >= fontScale.stackAt;
  const { action } = bar;

  return (
    <CartRunBottomPanel padding="slim">
      <ScrollView
        testID="coupang-save-bar"
        style={{ maxHeight: height * ratio.saveBarMax }}
        bounces={false}
      >
        <View style={[styles.row, stacked && styles.stacked]}>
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
    minHeight: size.hit,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  stacked: { flexDirection: "column", alignItems: "stretch", gap: space.xs },
  text: { flex: 1 },
  menuStacked: { alignSelf: "flex-start" },
});
