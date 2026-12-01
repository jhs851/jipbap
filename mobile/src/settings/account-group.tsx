import { AdminRow } from "../admin/admin-row";
import { FormGroup } from "../ui/form-group";
import { AccountRow } from "./account-row";

/**
 * 설정 맨 위 첫 묶음 "계정" (design-v3 34.1, v2 5.1 0번). 칸: 내 계정, 사용자 관리(심바 계정만, 32.1).
 * 설정을 불러오지 못해도 보인다 (로그아웃할 길이 늘 있어야 한다).
 */
export function AccountGroup() {
  return (
    <FormGroup header="계정">
      <AccountRow />
      <AdminRow />
    </FormGroup>
  );
}
