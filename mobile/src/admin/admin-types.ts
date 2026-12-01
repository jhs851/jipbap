/**
 * 사용자 관리 API의 모양 (docs/api-v3.md 3.2 `/api/admin/*`, B3-12·14·19).
 * 타입은 v3/after-b의 domain/api-responses.ts(Applicant, ApprovedUser 등)에 있고 메인에는 아직 없어 여기 같은 모양으로 둔다.
 * merge 뒤에는 이 파일을 지우고 domain에서 가져온다 (F3-06 보고).
 */
import type { LoginProvider } from "../../../domain/api-responses.ts";

export type Applicant = {
  userId: string;
  name: string;
  email: string;
  provider: LoginProvider;
  /** 신청 시각 (ISO 8601) */
  appliedAt: string;
};

export type ApprovedUser = {
  userId: string;
  name: string;
  /** 승인 시각 (ISO 8601). 마이그레이션 B가 승인한 심바 계정은 B 배포 시각 */
  approvedAt: string | null;
  aiEnabled: boolean;
  autoCartEnabled: boolean;
  /** 이메일+비밀번호로 로그인할 수 있는가 (임시 비밀번호 칸을 보일지) */
  hasPassword: boolean;
  /** 이번 달(한국 1일 00:00부터) AI 호출 수와 대략 금액(달러) */
  aiThisMonth: { calls: number; approxUsd: number };
  /**
   * 관리자(심바 자신)인가. 지금 API에는 없다: 자기 줄을 가를 값이 필요해 be에 요청했다 (F3-07 보고).
   * 없으면 /api/me의 이름과 같은 첫 줄을 자기로 본다
   */
  role?: "user" | "admin";
};
