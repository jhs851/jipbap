/**
 * 신청서 보내기 (design-v3 31.5 "보낸 뒤" 표).
 * - 이메일 신청: `POST /api/auth/sign-up/email` (이메일, 비밀번호, 이름, age14, termsVersion). 성공하면 세션이 생긴다
 * - Apple·Google 신청: `POST /api/me/application` (이름, age14, termsVersion)
 * 서버의 칸 오류(application_invalid)는 앱 검사와 같은 문구로 돌려준다.
 */
import {
  type ApplicationError,
  TERMS_VERSION,
} from "../../../domain/account.ts";
import type { SubmitApplicationResult } from "../../../domain/api-responses.ts";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";
import type { ApplicationDraft, ApplicationErrors } from "./application-rules";
import { authClient } from "./auth-client";
import {
  APPLY_AGE_REQUIRED,
  APPLY_NAME_REQUIRED,
  APPLY_TERMS_OUTDATED,
  APPLY_TERMS_REQUIRED,
  applyNameTooLong,
} from "./auth-messages";

export type SubmitResult =
  | { kind: "success" }
  | { kind: "already-applied" }
  | { kind: "field-errors"; errors: ApplicationErrors; outdatedTerms: boolean }
  | { kind: "email-in-use" }
  | { kind: "too-many"; retryAfterSeconds: number | null }
  | { kind: "offline" }
  | { kind: "failed" };

function errorsFromServer(
  errors: readonly ApplicationError[],
  name: string,
): { errors: ApplicationErrors; outdatedTerms: boolean } {
  const result: ApplicationErrors = {};
  let outdatedTerms = false;
  for (const { field, code } of errors) {
    if (field === "name") {
      result.name =
        code === "too_long"
          ? applyNameTooLong([...name.trim()].length)
          : APPLY_NAME_REQUIRED;
    } else if (field === "age14") {
      result.age14 = APPLY_AGE_REQUIRED;
    } else if (field === "terms") {
      outdatedTerms = code === "outdated_version";
      result.terms = outdatedTerms
        ? APPLY_TERMS_OUTDATED
        : APPLY_TERMS_REQUIRED;
    }
  }
  return { errors: result, outdatedTerms };
}

export async function submitEmailApplication(
  draft: ApplicationDraft,
): Promise<SubmitResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  let retryAfter: string | null = null;
  try {
    const { error } = await authClient.$fetch<unknown>("/sign-up/email", {
      method: "POST",
      body: {
        email: draft.email.trim(),
        password: draft.password,
        name: draft.name.trim(),
        age14: true,
        termsVersion: TERMS_VERSION,
      },
      signal: abort.signal,
      onResponse: (context) => {
        retryAfter = context.response.headers.get("X-Retry-After");
      },
    });
    if (error === null) return { kind: "success" };
    if (error.status === 0) return { kind: "offline" };
    if (error.status === 429) {
      const seconds = retryAfter === null ? Number.NaN : Number(retryAfter);
      return {
        kind: "too-many",
        retryAfterSeconds:
          Number.isFinite(seconds) && seconds > 0 ? seconds : null,
      };
    }
    const body = error as { code?: string; errors?: ApplicationError[] };
    if (body.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return { kind: "email-in-use" };
    }
    if (body.code === "APPLICATION_INVALID" && Array.isArray(body.errors)) {
      return {
        kind: "field-errors",
        ...errorsFromServer(body.errors, draft.name),
      };
    }
    return { kind: "failed" };
  } catch {
    return abort.signal.aborted ? { kind: "failed" } : { kind: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

export async function submitSocialApplication(
  draft: ApplicationDraft,
): Promise<SubmitResult> {
  const result = await requestApi<
    Extract<SubmitApplicationResult, { ok: true }>,
    Extract<SubmitApplicationResult, { ok: false }>
  >("/api/me/application", {
    method: "POST",
    body: { name: draft.name.trim(), age14: true, termsVersion: TERMS_VERSION },
    rejectionReasons: ["application_invalid", "already_applied"],
  });
  if (result.kind === "success") return { kind: "success" };
  if (result.kind === "unexpected") {
    return result.network === true ? { kind: "offline" } : { kind: "failed" };
  }
  if (result.body.reason === "already_applied")
    return { kind: "already-applied" };
  return {
    kind: "field-errors",
    ...errorsFromServer(result.body.errors, draft.name),
  };
}
