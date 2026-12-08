import { StyleSheet, Text, View } from "react-native";
import type { Applicant } from "../../../domain/api-responses.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { NO_APPLICANTS } from "./admin-messages";
import { ApplicantRow } from "./applicant-row";

type ApplicantGroupProps = {
  applicants: Applicant[];
  busy: { userId: string; decision: "approve" | "reject" } | null;
  locked: boolean;
  notice: { kind: NoticeKind; text: string } | null;
  onDecide: (
    userId: string,
    name: string,
    decision: "approve" | "reject",
  ) => void;
};

/** 신청 묶음 (design-v3 32.3): 머리말 **신청 {n}**, 신청 시각 순, 0건이면 빈 칸. 아래 8에 결과 알림 줄 */
export function ApplicantGroup({
  applicants,
  busy,
  locked,
  notice,
  onDecide,
}: ApplicantGroupProps) {
  const colors = useColors();
  return (
    <View testID="admin-applicants">
      <FormGroup
        header={applicants.length === 0 ? "신청" : `신청 ${applicants.length}`}
      >
        {applicants.length === 0 ? (
          <View style={styles.empty}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.emptyText, { color: colors.inkMuted }]}
            >
              {NO_APPLICANTS}
            </Text>
          </View>
        ) : (
          applicants.map((applicant) => (
            <ApplicantRow
              key={applicant.userId}
              applicant={applicant}
              busy={busy?.userId === applicant.userId ? busy.decision : null}
              locked={locked}
              onDecide={(decision) =>
                onDecide(applicant.userId, applicant.name, decision)
              }
            />
          ))
        )}
      </FormGroup>
      {notice !== null && (
        <View style={styles.notice}>
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    minHeight: size.row,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  emptyText: { ...font.body },
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
