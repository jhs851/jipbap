import { useRef } from "react";
import {
  StyleSheet,
  Text,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { NoticeLine } from "../ui/notice-line";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { CoupangSaveAmountRow } from "./coupang-save-amount-row";
import { amountHelpOf, type SaveTarget } from "./coupang-save-model";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";
import type { AmountEntry } from "./use-coupang-save";

type CoupangSaveAmountProps = {
  target: SaveTarget;
  entry: AmountEntry;
  saving: boolean;
  /** 저장 실패 알림 줄 (단추 위 8, 55.5 표) */
  notice: string | null;
  onType: (text: string) => void;
  onCancel: () => void;
  /** 저장. 1개의 양이 잘못돼 보내지 않았으면 false (숫자 칸에 초점) */
  onSave: () => Promise<boolean>;
};

/**
 * 1개의 양 입력 (design-v3 55.5): 같은 아래 판이 입력으로 바뀐다. 제목 · 상품 이름(1줄, 55.14-3) · 입력 줄 · 도움말 · (오류) · 취소/저장.
 * 분량 없는 살 것·단위 없는 재료는 입력 줄 대신 한 줄(키보드 없음). 배율 1.5 이상이면 단추를 쌓는다(위 취소, 아래 저장).
 */
export function CoupangSaveAmount({
  target,
  entry,
  saving,
  notice,
  onType,
  onCancel,
  onSave,
}: CoupangSaveAmountProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const input = useRef<TextInputInstance>(null);
  const unit = target.amount.kind === "unit" ? target.amount.unit : null;

  async function save() {
    const sent = await onSave();
    if (!sent) input.current?.focus();
  }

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
          <View style={styles.row}>
            <CoupangSaveAmountRow
              value={entry.text}
              unit={unit}
              help={amountHelpOf(unit)}
              error={entry.error}
              editable={!saving}
              onChangeText={onType}
              inputRef={input}
            />
          </View>
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.help, { color: colors.inkMuted }]}
          >
            {amountHelpOf(unit)}
          </Text>
          {entry.error !== null && (
            <View style={styles.error}>
              <SfSymbol
                name="exclamationmark.circle.fill"
                size={size.iconSmall}
                color={colors.danger}
              />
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
      <View
        style={[
          styles.buttons,
          notice !== null && styles.buttonsAfterNotice,
          stacked && styles.buttonsStacked,
        ]}
      >
        <View style={!stacked && styles.half}>
          <SecondaryButton
            label={COUPANG_SAVE_TEXT.cancel}
            disabled={saving}
            onPress={onCancel}
          />
        </View>
        <View style={!stacked && styles.half}>
          <PrimaryButton
            label={COUPANG_SAVE_TEXT.save}
            busy={saving}
            busyLabel={COUPANG_SAVE_TEXT.saving}
            onPress={() => void save()}
          />
        </View>
      </View>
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
    alignItems: "center",
    gap: space.xxs,
    marginTop: space.xxs,
  },
  errorText: { ...font.footnote, flex: 1 },
  notice: { marginTop: space.md },
  buttons: { flexDirection: "row", gap: space.xs, marginTop: space.md },
  buttonsAfterNotice: { marginTop: space.xs },
  buttonsStacked: { flexDirection: "column" },
  half: { flex: 1 },
});
