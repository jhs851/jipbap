import { useRef } from "react";
import {
  type HostInstance,
  type LayoutChangeEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { fontScale, space } from "../theme/tokens";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { useFlashOnOverflow } from "../ui/use-flash-on-overflow";
import { CoupangSaveAmountFields } from "./coupang-save-amount-fields";
import type { SaveTarget } from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import type { AmountEntry } from "./use-coupang-save";
import { useRevealAmountRow } from "./use-reveal-amount-row";

type CoupangSaveAmountProps = {
  target: SaveTarget;
  entry: AmountEntry;
  saving: boolean;
  /** 저장 실패 알림 줄 (단추 위 8, 55.5 표) */
  notice: string | null;
  /**
   * 판 내용 높이 한도 (안쪽 위아래·아래 안전 영역 뺌). 키보드가 내려가 있으면 창 높이 × ratio.savePanelMax,
   * 올라오면 없음 — 머리 아래부터 키보드 위까지 다 쓴다(55.3 표)
   */
  maxHeight: number | undefined;
  onType: (text: string) => void;
  onCancel: () => void;
  /** 저장. 1개의 양이 잘못돼 보내지 않았으면 false (숫자 칸에 초점) */
  onSave: () => Promise<boolean>;
};

/**
 * 1개의 양 입력 판의 내용 (design-v3 55.5, BUG-RA-5): 위 **스크롤 영역**(제목 · 이름 · 입력 줄 · 도움말 · 오류 · 실패 줄)과
 * 아래 **고정 단추 영역**. 넘치면 스크롤 영역만 스크롤하고 단추 영역은 늘 판 아래에 보인다(55.3 표).
 * 배율 1.5 미만: 단추 영역 = 취소 · 저장 나란히(스크롤 영역 아래 16, 실패 줄 뒤 8).
 * 배율 1.5 이상: 단추 영역 = 저장 하나(폭 전체, 스크롤 영역 아래 8), 취소는 스크롤 영역 끝(55.5 6번).
 * 스크롤 영역이 넘치면 열릴 때 스크롤 막대를 한 번 비추고, 입력 줄(오류 줄) 아래 끝이 보이게 맞춘다(55.8).
 */
export function CoupangSaveAmount({
  target,
  entry,
  saving,
  notice,
  maxHeight,
  onType,
  onCancel,
  onSave,
}: CoupangSaveAmountProps) {
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const input = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const revealTarget = useRef<HostInstance>(null);
  const flash = useFlashOnOverflow(scroll);
  const reveal = useRevealAmountRow({
    scrollRef: scroll,
    targetRef: revealTarget,
    error: entry.error,
  });
  const gap = notice !== null ? space.xs : space.md;

  async function save() {
    const sent = await onSave();
    if (!sent) input.current?.focus();
  }

  function onScrollLayout(event: LayoutChangeEvent) {
    flash.onLayout(event);
    reveal.onScrollLayout();
  }

  const cancel = (
    <SecondaryButton
      label={COUPANG_SAVE_TEXT.cancel}
      disabled={saving}
      onPress={onCancel}
    />
  );
  const saveButton = (
    <PrimaryButton
      label={COUPANG_SAVE_TEXT.save}
      busy={saving}
      busyLabel={COUPANG_SAVE_TEXT.saving}
      onPress={() => void save()}
    />
  );

  return (
    <View
      testID="coupang-save-panel"
      style={[styles.panel, maxHeight !== undefined && { maxHeight }]}
    >
      <ScrollView
        ref={scroll}
        testID="coupang-save-panel-scroll"
        style={styles.scroll}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        onLayout={onScrollLayout}
        onContentSizeChange={flash.onContentSizeChange}
      >
        <CoupangSaveAmountFields
          target={target}
          entry={entry}
          saving={saving}
          notice={notice}
          onType={onType}
          inputRef={input}
          revealRef={revealTarget}
        />
        {stacked && <View style={{ marginTop: gap }}>{cancel}</View>}
      </ScrollView>
      <View
        testID="coupang-save-panel-buttons"
        style={
          stacked ? styles.buttonsStacked : [styles.buttons, { marginTop: gap }]
        }
      >
        {stacked ? (
          saveButton
        ) : (
          <>
            <View style={styles.half}>{cancel}</View>
            <View style={styles.half}>{saveButton}</View>
          </>
        )}
      </View>
    </View>
  );
}

// 스크롤 영역만 줄어든다(flexShrink 1, 내용보다 커지지 않음). 단추 영역은 줄지 않는다
const styles = StyleSheet.create({
  panel: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  buttons: { flexDirection: "row", gap: space.xs },
  buttonsStacked: { marginTop: space.xs },
  half: { flex: 1 },
});
