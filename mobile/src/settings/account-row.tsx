import { router } from "expo-router";
import { useAuth } from "../auth/auth-context";
import { PushRow } from "../ui/push-row";

/**
 * 설정 "계정" 묶음의 칸 내 계정 (design-v3 34.1): 왼쪽 내 계정, 오른쪽 이름(inkMuted) + chevron.right. 누르면 34.2로 밀어 들어간다.
 * 이름은 마지막으로 읽은 /api/me의 name. 없으면 값 없이 화살표만. 배율 1.5 이상이면 이름과 화살표를 라벨 아래 줄에 둔다.
 */
export function AccountRow() {
  const { session } = useAuth();
  const name = session.kind === "signed-in" ? (session.me?.name ?? "") : "";
  return (
    <PushRow
      label="내 계정"
      value={name}
      accessibilityLabel={name === "" ? "내 계정" : `내 계정, ${name}`}
      onPress={() => router.push("/settings/account")}
      testID="settings-account-row"
    />
  );
}
