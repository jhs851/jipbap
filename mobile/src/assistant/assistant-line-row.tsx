import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CircleCheck } from "../ui/circle-check";
import { NoticeLine } from "../ui/notice-line";
import { SegmentedChoice } from "../ui/segmented-choice";
import type { LineContent, OutKind } from "./assistant-line-format";
import {
  CHOOSE_OUT_KIND,
  LONG_TEXT_AFTER,
  LONG_TEXT_BEFORE,
  OUT_KIND_LABELS,
} from "./assistant-messages";
import { AssistantMutedNotice } from "./assistant-muted-notice";
import type { LineChoice } from "./assistant-selection";
import { ChangedCells } from "./changed-cells";

const OUT_KIND_OPTIONS = [
  { label: OUT_KIND_LABELS.eat_out, value: "eat_out" },
  { label: OUT_KIND_LABELS.skip, value: "skip" },
] as const;

type AssistantLineRowProps = {
  content: LineContent;
  choice: LineChoice;
  /** 외식·스킵 분할 단추가 있는 줄 (표시·기억해 두기, 16.5) */
  hasKindChoice: boolean;
  /**
   * 빼 둔 앞 줄 때문에 함께 빠진 줄의 알림 (새로 짜기 줄 16.5, 새 재료에 기대는 줄 design-v3 57.2).
   * 있으면 체크를 누를 수 없다. 함께 빠지지 않았으면 null
   */
  lockedNotice: string | null;
  /** 적용 중 (16.8): 체크·분할 단추를 누를 수 없다 */
  disabled: boolean;
  /** 적용 때 이 줄이 거절된 사유 문구 (16.8) */
  rejection: string | null;
  onToggle: () => void;
  onChoose: (kind: OutKind) => void;
};

/**
 * 할 일 한 줄 (docs/design-v2.md 16.4): 왼쪽 동그라미 체크(체크됨 = 적용에 넣음) + 12 + 제목(headline) +
 * 4 + 자세한 줄들(subheadline inkMuted, 줄 사이 4). 뺀 줄은 글자가 모두 inkMuted. 칸 안쪽 위아래 12, 좌우 16.
 * 고르기 줄은 자세한 줄 아래 8에 분할 단추 **외식 | 스킵**, 고르기 전이면 그 아래 4에 알림. 자르지 않는다.
 */
export function AssistantLineRow({
  content,
  choice,
  hasKindChoice,
  lockedNotice,
  disabled,
  rejection,
  onToggle,
  onChoose,
}: AssistantLineRowProps) {
  const colors = useColors();
  const titleColor = choice.included ? colors.ink : colors.inkMuted;
  return (
    <View style={styles.row} testID="assistant-line">
      <View style={styles.check}>
        <CircleCheck
          label={`${content.title}, 적용에 넣기`}
          checked={choice.included}
          disabled={disabled || lockedNotice !== null}
          onPress={onToggle}
        />
      </View>
      <View style={styles.body}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.title, { color: titleColor }]}
        >
          {content.title}
        </Text>
        {content.details.map((detail) => (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key={detail}
            style={[styles.detail, { color: colors.inkMuted }]}
          >
            {detail}
          </Text>
        ))}
        {/* 긴 값 (18.1 싫어하는 재료): 지금(footnote inkMuted) 아래 지금 문장, 8 아래 바꾼 뒤 아래 새 문장. 자르지 않는다 */}
        {content.longText !== null && (
          <View>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.longLabel, { color: colors.inkMuted }]}
            >
              {LONG_TEXT_BEFORE}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.detail, { color: colors.inkMuted }]}
            >
              {content.longText.before}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[
                styles.longLabel,
                styles.longAfter,
                { color: colors.inkMuted },
              ]}
            >
              {LONG_TEXT_AFTER}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.detail, { color: titleColor }]}
            >
              {content.longText.after}
            </Text>
          </View>
        )}
        {content.changedCells.length > 0 && (
          <ChangedCells cells={content.changedCells} />
        )}
        {hasKindChoice && (
          <View style={styles.choice}>
            <SegmentedChoice
              label={`${content.title}, 외식 또는 스킵`}
              options={OUT_KIND_OPTIONS}
              value={choice.kind}
              onChange={(value) => onChoose(value as OutKind)}
              disabled={disabled}
            />
            {choice.kind === null && (
              <View style={styles.chooseNotice}>
                <NoticeLine kind="notice" text={CHOOSE_OUT_KIND} />
              </View>
            )}
          </View>
        )}
        {content.warnings.map((warning) => (
          <View key={warning} style={styles.notice}>
            <NoticeLine kind="notice" text={warning} />
          </View>
        ))}
        {/* 경고 바로 아래 4 (design-v3 50.1 무리한 목표 상담 권함) */}
        {content.warningNote !== null && (
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.footnote, { color: colors.inkMuted }]}
          >
            {content.warningNote}
          </Text>
        )}
        {/* 칸 맨 아래 8: 숫자 안내 → 4 → 의학 조언 문구 (50.1). 줄을 빼도 보인다 */}
        {content.footnotes.map((footnote, index) => (
          <Text
            lineBreakStrategyIOS="hangul-word"
            key={footnote}
            style={[
              styles.footnote,
              index === 0 && styles.footnoteFirst,
              { color: colors.inkMuted },
            ]}
          >
            {footnote}
          </Text>
        ))}
        {lockedNotice !== null && (
          <View style={styles.notice}>
            <AssistantMutedNotice text={lockedNotice} />
          </View>
        )}
        {rejection !== null && (
          <View style={styles.notice}>
            <NoticeLine kind="failure" text={rejection} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  // 체크를 제목 첫 줄의 가운데에 맞춘다
  check: { marginTop: (font.headline.lineHeight - size.check) / 2 },
  body: { flex: 1, gap: space.xxs },
  title: { ...font.headline },
  detail: { ...font.subheadline },
  longLabel: { ...font.footnote },
  longAfter: { marginTop: space.xs },
  // 분할 단추 칸은 좌우 16을 스스로 둔다. 그만큼 밖으로 내어 단추가 글자 열의 폭 전체가 되게 한다 (16.5)
  choice: { marginTop: space.xs - space.xxs, marginHorizontal: -space.md },
  chooseNotice: { marginTop: space.xxs, paddingHorizontal: space.md },
  notice: { marginTop: space.xs - space.xxs },
  footnote: { ...font.footnote },
  footnoteFirst: { marginTop: space.xs - space.xxs },
});
