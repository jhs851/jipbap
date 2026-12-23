import type { RefObject } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { SfSymbol } from "../ui/sf-symbol";
import { CoupangSaveAmountRow } from "./coupang-save-amount-row";
import { amountHelpOf, type SaveTarget } from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import type { AmountEntry } from "./use-coupang-save";

type CoupangSaveAmountFieldsProps = {
  target: SaveTarget;
  entry: AmountEntry;
  saving: boolean;
  notice: string | null;
  onType: (text: string) => void;
  inputRef: RefObject<TextInputInstance | null>;
  /** 스크롤로 맞출 것: 입력 줄, 오류 줄이 있으면 오류 줄 (55.8) */
  revealRef: RefObject<HostInstance | null>;
};

/**
 * 1개의 양 입력 판의 스크롤 영역 글 (design-v3 55.5 1~5번): 제목 · 상품 이름(1줄) · 입력 줄 · 도움말 · (오류) · (저장 실패 알림 줄).
 * 분량 없는 살 것·단위 없는 재료는 입력 줄 대신 한 줄(키보드 없음). 단추는 판이 둔다(55.5 6번).
 */
export function CoupangSaveAmountFields({
  target,
  entry,
  saving,
  notice,
  onType,
  inputRef,
  revealRef,
}: CoupangSaveAmountFieldsProps) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  // 오류 줄 아이콘을 글의 첫 줄 가운데에 (55.5 5번, 54.5와 같음 — BUG-RA-9)
  const errorFirstLine = Math.ceil(font.footnote.lineHeight * fontScale);
  const unit = target.amount.kind === "unit" ? target.amount.unit : null;
  return (
    <>
      <Text
        accessibilityRole="header"
        lineBreakStrategyIOS="hangul-word"
        style={[styles.title, { color: colors.ink }]}
      >
        {entry.mode === "fix"
          ? COUPANG_SAVE_TEXT.amountTitleFix(target.name)
          : COUPANG_SAVE_TEXT.amountTitleSave(target.name)}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        numberOfLines={1}
        style={[styles.name, { color: colors.inkMuted }]}
      >
        {entry.page.productName}
      </Text>
      {unit === null ? (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.help, { color: colors.inkMuted }]}
        >
          {COUPANG_SAVE_TEXT.amountNotUsed}
        </Text>
      ) : (
        <>
          <View
            ref={entry.error === null ? revealRef : undefined}
            style={styles.row}
          >
            <CoupangSaveAmountRow
              value={entry.text}
              unit={unit}
              help={amountHelpOf(unit)}
              error={entry.error}
              editable={!saving}
              onChangeText={onType}
              inputRef={inputRef}
            />
          </View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.help, { color: colors.inkMuted }]}
          >
            {amountHelpOf(unit)}
          </Text>
          {entry.error !== null && (
            <View ref={revealRef} style={styles.error}>
              <View
                testID="coupang-save-amount-error-icon"
                style={[styles.errorIcon, { height: errorFirstLine }]}
              >
                <SfSymbol
                  name="exclamationmark.circle.fill"
                  size={size.iconSmall}
                  color={colors.danger}
                />
              </View>
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.errorText, { color: colors.danger }]}
              >
                {entry.error}
              </Text>
            </View>
          )}
        </>
      )}
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind="failure" text={notice} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...font.headline },
  name: { ...font.footnote, marginTop: space.xxs },
  row: { marginTop: space.sm },
  help: { ...font.footnote, marginTop: space.xxs },
  error: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    marginTop: space.xxs,
  },
  errorIcon: { justifyContent: "center" },
  errorText: { ...font.footnote, flex: 1 },
  notice: { marginTop: space.md },
});
