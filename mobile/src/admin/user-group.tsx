import { StyleSheet, Text, View } from "react-native";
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
  AUTO_CART_LABEL,
  MAKE_TEMPORARY_PASSWORD,
  MAKING_TEMPORARY_PASSWORD,
  USAGE_FOOTER,
} from "./admin-messages";
import { AdminSwitchRow } from "./admin-switch-row";

type UserGroupProps = {
  user: ApprovedUser;
  /** 첫 묶음의 머리말 **사용자 {n}** (32.2) */
  header?: string;
  /** 마지막 묶음이면 꼬리말 (이번 달 세는 법) */
  last: boolean;
  /** 보내는 중인 AI 값 (스위치는 새 값 모습, 32.4) */
  pendingAi: boolean | null;
  /** 보내는 중인 쿠팡 자동 담기 값 (AI와 같은 규칙, 32.4) */
  pendingAutoCart: boolean | null;
  makingPassword: boolean;
  /** 이 화면의 다른 일이 처리 중 (한 번에 하나) */
  locked: boolean;
  notice: { kind: NoticeKind; text: string } | null;
  onToggleAi: (next: boolean) => void;
  onToggleAutoCart: (next: boolean) => void;
  onMakePassword: () => void;
};

/**
 * 승인된 사용자 한 명의 묶음 (design-v3 32.4): 이름·승인 날짜, AI 스위치, 이번 달 AI 사용, 쿠팡 자동 담기 스위치(심바 자신도 스위치),
 * 임시 비밀번호 만들기
 */
export function UserGroup({
  user,
  header,
  last,
  pendingAi,
  pendingAutoCart,
  makingPassword,
  locked,
  notice,
  onToggleAi,
  onToggleAutoCart,
  onMakePassword,
}: UserGroupProps) {
  const colors = useColors();
  /** 심바 자신: 이름 뒤 (나), 오른쪽 관리자, AI는 늘 켜짐 값, 임시 비밀번호 없음 (32.4) */
  const self = user.isSelf;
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
          <AdminSwitchRow
            label="AI"
            accessibilityLabel={`${user.name} AI`}
            value={pendingAi ?? user.aiEnabled}
            pending={pendingAi !== null}
            disabled={locked || pendingAi !== null}
            onValueChange={onToggleAi}
            testID="admin-user-ai"
          />
        )}
        <ValueRow
          label="이번 달 AI 사용"
          value={formatAiUsage(user.aiThisMonth)}
        />
        <AdminSwitchRow
          label={AUTO_CART_LABEL}
          accessibilityLabel={`${user.name} ${AUTO_CART_LABEL}`}
          value={pendingAutoCart ?? user.autoCartEnabled}
          pending={pendingAutoCart !== null}
          disabled={locked || pendingAutoCart !== null}
          onValueChange={onToggleAutoCart}
          testID="admin-user-auto-cart"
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
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
