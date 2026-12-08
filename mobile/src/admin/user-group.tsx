import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import type { ApprovedUser } from "../../../domain/api-responses.ts";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { formatKstDay } from "../time/kst-day";
import { FormGroup } from "../ui/form-group";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { formatAiUsage } from "./admin-format";
import {
  MAKE_TEMPORARY_PASSWORD,
  MAKING_TEMPORARY_PASSWORD,
  USAGE_FOOTER,
} from "./admin-messages";

type UserGroupProps = {
  user: ApprovedUser;
  /** 첫 묶음의 머리말 **사용자 {n}** (32.2) */
  header?: string;
  /** 마지막 묶음이면 꼬리말 (이번 달 세는 법) */
  last: boolean;
  /** 보내는 중인 AI 값 (스위치는 새 값 모습, 32.4) */
  pendingAi: boolean | null;
  makingPassword: boolean;
  /** 이 화면의 다른 일이 처리 중 (한 번에 하나) */
  locked: boolean;
  notice: { kind: NoticeKind; text: string } | null;
  onToggleAi: (next: boolean) => void;
  onMakePassword: () => void;
};

/** 승인된 사용자 한 명의 묶음 (design-v3 32.4): 이름·승인 날짜, AI 스위치, 이번 달 AI 사용, 임시 비밀번호 만들기 */
export function UserGroup({
  user,
  header,
  last,
  pendingAi,
  makingPassword,
  locked,
  notice,
  onToggleAi,
  onMakePassword,
}: UserGroupProps) {
  const colors = useColors();
  /** 심바 자신: 이름 뒤 (나), 오른쪽 관리자, AI는 늘 켜짐 값, 임시 비밀번호 없음 (32.4) */
  const self = user.isSelf;
  const aiValue = pendingAi ?? user.aiEnabled;
  const name = self ? `${user.name} (나)` : user.name;
  return (
    <View testID="admin-user">
      <FormGroup header={header} footer={last ? USAGE_FOOTER : undefined}>
        <View
          accessible
          accessibilityLabel={
            self
              ? `${name}, 관리자`
              : user.approvedAt === null
                ? name
                : `${name}, ${formatKstDay(user.approvedAt)} 승인`
          }
          style={styles.nameRow}
        >
          <View style={styles.nameText}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.name, { color: colors.ink }]}
            >
              {name}
            </Text>
            {!self && user.approvedAt !== null && (
              <Text
                lineBreakStrategyIOS="hangul-word"
                style={[styles.meta, { color: colors.inkMuted }]}
              >
                {`${formatKstDay(user.approvedAt)} 승인`}
              </Text>
            )}
          </View>
          {self && (
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.value, { color: colors.inkMuted }]}
            >
              관리자
            </Text>
          )}
        </View>
        {self ? (
          <ValueRow label="AI" value="켜짐" />
        ) : (
          <View style={styles.switchRow}>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.label, { color: colors.ink }]}
            >
              AI
            </Text>
            {pendingAi !== null && (
              <ActivityIndicator size="small" color={colors.inkMuted} />
            )}
            <Switch
              accessibilityLabel={`${user.name} AI`}
              value={aiValue}
              disabled={locked || pendingAi !== null}
              onValueChange={onToggleAi}
              trackColor={{ true: colors.accent }}
              testID="admin-user-ai"
              style={styles.switchCentered}
            />
          </View>
        )}
        <ValueRow
          label="이번 달 AI 사용"
          value={formatAiUsage(user.aiThisMonth)}
        />
        {!self && user.hasPassword && (
          <TextButtonRow
            label={MAKE_TEMPORARY_PASSWORD}
            busy={makingPassword}
            busyLabel={MAKING_TEMPORARY_PASSWORD}
            disabled={locked}
            onPress={onMakePassword}
          />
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
  nameRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  nameText: { flex: 1, gap: space.xxs },
  name: { ...font.headline },
  meta: { ...font.footnote, fontVariant: ["tabular-nums"] },
  value: { ...font.body },
  switchRow: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body, flex: 1 },
  // RN iOS Switch의 기본 alignSelf flex-start를 나란한 줄에서 가운데로 (rating-reminder-rows와 같다)
  switchCentered: { alignSelf: "center" },
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
