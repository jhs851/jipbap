import { AdminRow } from "../admin/admin-row";
import { useAuth } from "../auth/auth-context";
import { FormGroup } from "../ui/form-group";
import { AccountRow } from "./account-row";

/**
 * 설정 맨 위 첫 묶음 "계정" (design-v3 34.1, v2 5.1 0번). 칸: 내 계정, 사용자 관리(심바 계정만, 32.1).
 * 관리자가 아니면 사용자 관리 칸 자체를 넣지 않는다 (FormGroup이 칸 사이에만 구분선을 그어, 내 계정 아래 선이 남지 않게).
 * 설정을 불러오지 못해도 보인다 (로그아웃할 길이 늘 있어야 한다).
 */
export function AccountGroup() {
  const { session } = useAuth();
  const me = session.kind === "signed-in" ? session.me : null;
  return (
    <FormGroup header="계정">
      <AccountRow />
      {me?.role === "admin" && <AdminRow pending={me.pendingApplicants ?? 0} />}
    </FormGroup>
  );
}
