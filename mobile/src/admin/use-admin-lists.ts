import { useQuery } from "@tanstack/react-query";
import type { Applicant, ApprovedUser } from "../../../domain/api-responses.ts";
import { readApplicants, readApprovedUsers } from "./admin-requests";

export const APPLICANTS_QUERY_KEY = ["admin", "applicants"] as const;
export const ADMIN_USERS_QUERY_KEY = ["admin", "users"] as const;

/** 사용자 관리의 두 목록 (32.2): 신청자, 승인된 사용자. 둘을 함께 부르고 함께 다시 읽는다 */
export function useAdminLists() {
  const applicants = useQuery({
    queryKey: APPLICANTS_QUERY_KEY,
    queryFn: async (): Promise<Applicant[]> => {
      const result = await readApplicants();
      if (result.kind !== "success") throw new Error("신청 목록을 읽지 못했다");
      return result.body.view;
    },
  });
  const users = useQuery({
    queryKey: ADMIN_USERS_QUERY_KEY,
    queryFn: async (): Promise<ApprovedUser[]> => {
      const result = await readApprovedUsers();
      if (result.kind !== "success")
        throw new Error("사용자 목록을 읽지 못했다");
      return result.body.view;
    },
  });
  return { applicants, users };
}
