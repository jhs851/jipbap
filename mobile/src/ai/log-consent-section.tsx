import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { ValueRow } from "../ui/value-row";
import { ConsentRows } from "./consent-rows";
import {
  LOG_ALREADY_ON_NOTE,
  LOG_ALREADY_ON_VALUE,
  LOG_APP_OUTDATED,
  LOG_CONSENT_ROWS,
  LOG_SHEET_HEADER,
  LOG_SHEET_SWITCH_HINT,
  LOG_SHEET_SWITCH_READER,
  LOG_SWITCH_LABEL,
} from "./log-consent-messages";
import { LogSwitchRow } from "./log-switch-row";

type LogConsentSectionProps = {
  /** 이미 켠 사람이면 스위치 대신 "켜짐" 값과 끄는 곳 (33.9 4번) */
  alreadyOn: boolean;
  value: boolean;
  /** 처리 중이거나, 앱의 기록 문구가 옛것이거나, 서버가 그 버전을 받지 않았다 */
  disabled: boolean;
  /** 앱의 기록 문구가 옛것이면 라벨 아래 줄 (33.9 "보이는 때") */
  appOutdated: boolean;
  onValueChange: (value: boolean) => void;
};

/**
 * AI 동의 시트의 6-1 말로 시키기 기록 (선택 항목) (design-v3 33.2 6-1, 33.9): 24 → 머리말 **선택 항목** → 8 → 시트 안 상자 하나.
 * 스위치 칸 + 목적·남는 것·기간·켜지 않으면. 이미 켠 사람은 "켜짐" 값 칸 + 안내 칸 하나.
 * 스위치를 켜고 꺼도 아무것도 보내지 않는다 (보내는 때는 주 버튼, 33.3).
 */
export function LogConsentSection({
  alreadyOn,
  value,
  disabled,
  appOutdated,
  onValueChange,
}: LogConsentSectionProps) {
  const colors = useColors();
  return (
    <View style={styles.section} testID="log-consent-section">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.header, { color: colors.inkMuted }]}
      >
        {LOG_SHEET_HEADER}
      </Text>
      {alreadyOn ? (
        <ConsentRows
          belowHeader
          rows={[]}
          first={
            <>
              <ValueRow label={LOG_SWITCH_LABEL} value={LOG_ALREADY_ON_VALUE} />
              <View
                style={[styles.separator, { backgroundColor: colors.line }]}
              />
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.note, { color: colors.inkMuted }]}
              >
                {LOG_ALREADY_ON_NOTE}
              </Text>
            </>
          }
        />
      ) : (
        <ConsentRows
          belowHeader
          rows={LOG_CONSENT_ROWS}
          first={
            <LogSwitchRow
              value={value}
              disabled={disabled}
              labelNote={appOutdated ? LOG_APP_OUTDATED : undefined}
              accessibilityLabel={LOG_SHEET_SWITCH_READER}
              accessibilityHint={LOG_SHEET_SWITCH_HINT}
              onValueChange={onValueChange}
              testID="log-consent-switch"
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.lg },
  header: { ...font.footnote, paddingHorizontal: space.md },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  note: {
    ...font.footnote,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
