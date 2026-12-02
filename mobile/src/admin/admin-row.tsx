import { router } from "expo-router";
import { PushRow } from "../ui/push-row";
import { ADMIN_TITLE } from "./admin-messages";

type AdminRowProps = {
  /** 마지막으로 읽은 /api/me의 pendingApplicants */
  pending: number;
};

/**
 * 설정 "계정" 묶음의 둘째 칸 사용자 관리 (design-v3 32.1). 심바 계정(role admin)에만 둔다 (부르는 쪽이 가린다).
 * 대기 신청이 있으면 **신청 {n}** + 화살표, 0이면 화살표만. 배율 1.5 이상이면 값과 화살표를 라벨 아래 줄에 둔다.
 */
export function AdminRow({ pending }: AdminRowProps) {
  return (
    <PushRow
      label={ADMIN_TITLE}
      value={pending > 0 ? `신청 ${pending}` : ""}
      tabularValue
      accessibilityLabel={
        pending > 0 ? `${ADMIN_TITLE}, 기다리는 신청 ${pending}건` : ADMIN_TITLE
      }
      onPress={() => router.push("/settings/admin")}
      testID="settings-admin-row"
    />
  );
}
