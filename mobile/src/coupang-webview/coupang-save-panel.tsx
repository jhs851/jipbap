import { useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { font, fontWeight, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { TextButton } from "../ui/text-button";
import {
  currentSavedLineOf,
  type PanelState,
  type SaveTarget,
  savedAmountLineOf,
} from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";

type CoupangSavePanelProps = {
  state: PanelState;
  target: SaveTarget;
  busy: "saving" | "removing" | null;
  /** 판 안 실패 알림 줄 (지우지 못함 등) */
  notice: string | null;
  onAmount: (mode: "save" | "fix") => void;
  onReload: () => void;
  onRemove: () => void;
};

/** 판 첫 줄 (상태가 바뀌면 한 번 읽는다, 55.4). 알림 줄 상태는 NoticeLine이 스스로 읽는다 */
function firstLineOf(state: PanelState): string | null {
  switch (state.kind) {
    case "not-product":
      return COUPANG_SAVE_TEXT.notProduct;
    case "new":
    case "other":
      return `${COUPANG_SAVE_TEXT.nowViewing}, ${state.page.productName}`;
    case "same":
      return `${COUPANG_SAVE_TEXT.savedLabel}, ${state.page.productName}`;
    default:
      return null;
  }
}

/**
 * 저장 화면 아래 판의 내용 (design-v3 55.4 표): 여는 중 · 상품 화면이 아님 · 이름을 읽는 중 · 저장한 상품 없음 ·
 * 다른 상품 · 같은 상품 · 이름을 읽지 못함. 판 틀(바탕·구분선·안쪽·높이 50%)은 부르는 쪽.
 */
export function CoupangSavePanel({
  state,
  target,
  busy,
  notice,
  onAmount,
  onReload,
  onRemove,
}: CoupangSavePanelProps) {
  const colors = useColors();
  const saved = target.saved;
  const inactive = busy !== null;
  const firstLine = firstLineOf(state);

  useEffect(() => {
    if (firstLine !== null) {
      AccessibilityInfo.announceForAccessibility(firstLine);
    }
  }, [firstLine]);

  // 저장한 상품 지우기: 상품 화면이 아님은 12 아래, 다른·같은 상품은 8 아래 (55.4 표)
  const removeButton = (marginTop: number) =>
    saved === null ? null : (
      <View style={[styles.remove, { marginTop }]}>
        {notice !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="failure" text={notice} />
          </View>
        )}
        <TextButton
          label={
            busy === "removing"
              ? COUPANG_SAVE_TEXT.removing
              : COUPANG_SAVE_TEXT.remove
          }
          textStyle="footnote"
          tone="danger"
          disabled={inactive}
          onPress={onRemove}
        />
      </View>
    );

  if (state.kind === "opening") {
    return <NoticeLine kind="progress" text={COUPANG_SAVE_TEXT.opening} />;
  }
  if (state.kind === "name-unread") {
    return (
      <>
        <NoticeLine kind="failure" text={COUPANG_SAVE_TEXT.nameUnread} />
        <View style={styles.gap}>
          <SecondaryButton
            label={COUPANG_SAVE_TEXT.reload}
            onPress={onReload}
          />
        </View>
      </>
    );
  }
  if (state.kind === "not-product" || state.kind === "reading") {
    return (
      <>
        {state.kind === "not-product" ? (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.lead, { color: colors.inkMuted }]}
          >
            {COUPANG_SAVE_TEXT.notProduct}
          </Text>
        ) : (
          <NoticeLine kind="progress" text={COUPANG_SAVE_TEXT.readingName} />
        )}
        <View style={styles.gap}>
          <PrimaryButton label={COUPANG_SAVE_TEXT.saveThis} disabled />
        </View>
        {state.kind === "not-product" && removeButton(space.sm)}
      </>
    );
  }

  const same = state.kind === "same";
  return (
    <>
      <View
        accessible
        accessibilityLabel={firstLine ?? undefined}
        style={styles.product}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.label, { color: colors.inkMuted }]}
        >
          {same ? COUPANG_SAVE_TEXT.savedLabel : COUPANG_SAVE_TEXT.nowViewing}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          numberOfLines={3}
          style={[styles.name, { color: colors.ink }]}
        >
          {state.page.productName}
        </Text>
      </View>
      {state.kind === "other" && saved !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.sub, { color: colors.inkMuted }]}
        >
          {currentSavedLineOf(target.amount, saved)}
        </Text>
      )}
      {same && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.sub, { color: colors.inkMuted }]}
        >
          {savedAmountLineOf(target.amount, saved?.unitAmount ?? null)}
        </Text>
      )}
      {same ? (
        target.amount.kind === "unit" && (
          <View style={styles.gap}>
            <SecondaryButton
              label={COUPANG_SAVE_TEXT.fixAmount}
              disabled={inactive}
              onPress={() => onAmount("fix")}
            />
          </View>
        )
      ) : (
        <View style={styles.gap}>
          <PrimaryButton
            label={
              state.kind === "other"
                ? COUPANG_SAVE_TEXT.changeThis
                : COUPANG_SAVE_TEXT.saveThis
            }
            disabled={inactive}
            onPress={() => onAmount("save")}
          />
        </View>
      )}
      {removeButton(space.xs)}
    </>
  );
}

const styles = StyleSheet.create({
  lead: { ...font.subheadline },
  product: { gap: space.xxs },
  label: { ...font.footnote },
  name: { ...font.subheadline, fontWeight: fontWeight.semibold },
  sub: {
    ...font.footnote,
    marginTop: space.xxs,
    fontVariant: ["tabular-nums"],
  },
  gap: { marginTop: space.sm },
  remove: { alignItems: "flex-start" },
  notice: { alignSelf: "stretch", marginBottom: space.xs },
});
