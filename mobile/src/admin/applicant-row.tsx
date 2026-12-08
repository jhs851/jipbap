import {
  ActivityIndicator,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { Applicant } from "../../../domain/api-responses.ts";
import { loginMethodLabel } from "../auth/login-method-label";
import { font, fontScale, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { formatKstDateTime, formatKstForReader } from "./admin-format";
import { DECISION } from "./admin-messages";

type ApplicantRowProps = {
  applicant: Applicant;
  /** 이 칸에서 처리 중인 일 */
  busy: "approve" | "reject" | null;
  /** 이 화면의 다른 일이 처리 중 (한 번에 하나, 32.3) */
  locked: boolean;
  onDecide: (decision: "approve" | "reject") => void;
};

/**
 * 신청자 한 명의 칸 (design-v3 32.3): 이름(headline) / 로그인 수단 / 신청 시각, 아래 승인·거절 단추 나란히(반 폭, 44).
 * 글자 배율 1.5 이상이면 단추를 위아래로 쌓는다 (승인이 위).
 */
export function ApplicantRow({
  applicant,
  busy,
  locked,
  onDecide,
}: ApplicantRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const method = loginMethodLabel({
    providers: [applicant.provider],
    email: applicant.email,
  });
  const inactive = locked || busy !== null;

  function button(decision: "approve" | "reject") {
    const approve = decision === "approve";
    const label = approve ? "승인" : "거절";
    const working = busy === decision;
    return (
      <FadePressable
        accessibilityRole="button"
        accessibilityLabel={
          working ? DECISION[decision].busy : `${applicant.name} ${label}`
        }
        accessibilityState={{ disabled: inactive, busy: working }}
        disabled={inactive}
        onPress={() => onDecide(decision)}
        containerStyle={stacked ? undefined : styles.half}
        style={[
          styles.button,
          {
            backgroundColor: approve ? colors.accent : colors.surfaceMuted,
          },
        ]}
      >
        <View style={styles.buttonRow}>
          {working && (
            <ActivityIndicator
              size="small"
              color={approve ? colors.onAccent : colors.inkMuted}
            />
          )}
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[
              styles.buttonText,
              {
                color:
                  inactive && !working
                    ? colors.inkDisabled
                    : approve
                      ? colors.onAccent
                      : colors.danger,
              },
            ]}
          >
            {working ? DECISION[decision].busy : label}
          </Text>
        </View>
      </FadePressable>
    );
  }

  return (
    <View style={styles.row} testID="admin-applicant">
      <View
        accessible
        accessibilityLabel={`${applicant.name}, ${method.replace(" · ", ", ")}, ${formatKstForReader(applicant.appliedAt)} 신청`}
        style={styles.text}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.name, { color: colors.ink }]}
        >
          {applicant.name}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.meta, { color: colors.inkMuted }]}
        >
          {method}
        </Text>
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.meta, { color: colors.inkMuted }]}
        >
          {`${formatKstDateTime(applicant.appliedAt)} 신청`}
        </Text>
      </View>
      <View style={[styles.buttons, stacked && styles.stacked]}>
        {button("approve")}
        {button("reject")}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.md, paddingVertical: space.sm },
  text: { gap: space.xxs },
  name: { ...font.headline },
  meta: { ...font.footnote, fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", gap: space.xs, marginTop: space.sm },
  stacked: { flexDirection: "column" },
  half: { flex: 1 },
  button: {
    minHeight: size.hit,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  buttonText: { ...font.headline, textAlign: "center" },
});
