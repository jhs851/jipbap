/**
 * Apple·Google 로그인 (F3-02·F3-03, design-v3 31.3): 시스템 로그인 창에서 ID 토큰을 받아
 * `POST /api/auth/sign-in/social` `{ provider, idToken: { token, user? } }`로 보낸다 (api-v3 3.1).
 * 계정 지우기의 본인 확인(31.10 2번)도 같은 함수를 쓴다.
 * - 그 네이티브가 없는 빌드, Google iOS 클라이언트 ID(`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`)가 없는 빌드에서는 "unavailable"이다 (단추를 숨긴다).
 * - 창을 닫으면 "canceled" (문구 없음, D3-01 5번). 창 자체의 그 밖 오류는 "system-failed".
 * - 서버 응답은 31.3 결과 문구 표대로 나눈다: 503 PROVIDER_UNAVAILABLE, 401 OAUTH_LINK_ERROR·INVALID_TOKEN, 429, 응답 없음(오프라인), 그 밖.
 * - Google 라이브러리는 터보 모듈을 불러오는 순간 없으면 죽으므로, 있는 빌드에서만 require한다.
 * - Apple 로그인이 성공해 세션이 생기면, Apple이 준 `authorizationCode`를 `POST /api/me/apple-authorization` `{ code }`로 보낸다
 *   (F3-13, api-v3 3.2). 서버가 계정 삭제 때 Apple 토큰을 취소하는 데 쓴다. 결과와 상관없이 로그인은 성공으로 끝난다.
 *   code는 이 함수의 변수에만 있고 기기에 적거나 기록(로그)에 남기지 않는다. Google은 보내지 않는다 (리더십 결정).
 */
import * as AppleAuthentication from "expo-apple-authentication";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";
import { nativeAvailability } from "../ui/native-availability";
import { authClient } from "./auth-client";
import type { SocialProvider } from "./auth-messages";

export type SocialSignInResult =
  | { kind: "success" }
  | { kind: "canceled" }
  | { kind: "unavailable" }
  | { kind: "provider-unavailable" }
  | { kind: "link-error" }
  | { kind: "invalid-token" }
  | { kind: "system-failed" }
  | { kind: "too-many"; retryAfterSeconds: number | null }
  | { kind: "offline" }
  | { kind: "failed" };

type ProviderToken =
  | {
      kind: "token";
      token: string;
      user?: { name: { firstName?: string; lastName?: string } };
      /** Apple만: 토큰 취소용 일회 코드 (F3-13). 주지 않으면 null */
      authorizationCode?: string | null;
    }
  | { kind: "canceled" }
  | { kind: "unavailable" }
  | { kind: "system-failed" };

/** Google iOS 클라이언트 ID (SB3-01에서 만듦, 공개 값). 빌드 설정에서 읽는다 */
function googleIosClientId(): string | null {
  const value = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export function socialSignInAvailable(provider: SocialProvider): boolean {
  if (provider === "apple") return nativeAvailability.appleSignIn;
  return nativeAvailability.googleSignIn && googleIosClientId() !== null;
}

function hasCode(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  );
}

async function appleToken(): Promise<ProviderToken> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (credential.identityToken === null) return { kind: "system-failed" };
    // Apple은 이름을 첫 로그인 때만 준다. 서버가 신청서 이름 칸을 미리 채우는 데 쓴다 (31.5)
    const given = credential.fullName?.givenName ?? undefined;
    const family = credential.fullName?.familyName ?? undefined;
    return {
      kind: "token",
      token: credential.identityToken,
      authorizationCode: credential.authorizationCode,
      ...(given !== undefined || family !== undefined
        ? { user: { name: { firstName: given, lastName: family } } }
        : {}),
    };
  } catch (error) {
    if (hasCode(error) && error.code === "ERR_REQUEST_CANCELED") {
      return { kind: "canceled" };
    }
    return { kind: "system-failed" };
  }
}

let googleConfigured = false;

async function googleToken(): Promise<ProviderToken> {
  const iosClientId = googleIosClientId();
  if (iosClientId === null) return { kind: "unavailable" };
  const { GoogleSignin, statusCodes } =
    require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
  try {
    if (!googleConfigured) {
      GoogleSignin.configure({ iosClientId });
      googleConfigured = true;
    }
    const response = await GoogleSignin.signIn();
    if (response.type === "cancelled") return { kind: "canceled" };
    const token = response.data.idToken;
    // 서버 세션만 쓴다. 라이브러리가 기억한 Google 로그인은 바로 잊어 다음에 계정을 다시 고를 수 있게 한다
    void GoogleSignin.signOut().catch(() => {});
    return token === null
      ? { kind: "system-failed" }
      : { kind: "token", token };
  } catch (error) {
    if (hasCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { kind: "canceled" };
    }
    return { kind: "system-failed" };
  }
}

async function sendToken(
  provider: SocialProvider,
  token: Extract<ProviderToken, { kind: "token" }>,
): Promise<SocialSignInResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  let retryAfter: string | null = null;
  try {
    const { error } = await authClient.signIn.social(
      {
        provider,
        idToken: {
          token: token.token,
          ...(token.user === undefined ? {} : { user: token.user }),
        },
      },
      {
        signal: abort.signal,
        onResponse: (context) => {
          retryAfter = context.response.headers.get("X-Retry-After");
        },
      },
    );
    if (error === null) return { kind: "success" };
    return classifySocial(error.status, error.code, retryAfter);
  } catch {
    return abort.signal.aborted ? { kind: "failed" } : { kind: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

export function classifySocial(
  status: number,
  code: string | undefined,
  retryAfter: string | null,
): SocialSignInResult {
  if (status === 0) return { kind: "offline" };
  if (status === 429) {
    const seconds = retryAfter === null ? Number.NaN : Number(retryAfter);
    return {
      kind: "too-many",
      retryAfterSeconds:
        Number.isFinite(seconds) && seconds > 0 ? seconds : null,
    };
  }
  if (status === 503 && code === "PROVIDER_UNAVAILABLE") {
    return { kind: "provider-unavailable" };
  }
  if (status === 401 && code === "OAUTH_LINK_ERROR") {
    return { kind: "link-error" };
  }
  if (status === 401 && code === "INVALID_TOKEN") {
    return { kind: "invalid-token" };
  }
  return { kind: "failed" };
}

/**
 * 시스템 창 → 서버. onSending은 창이 토큰을 주고 서버에 보내기 시작할 때 부른다
 * (로그인 첫 화면은 이때 "로그인하는 중…" 진행 줄을 띄운다, 31.3).
 */
export async function signInWithProvider(
  provider: SocialProvider,
  onSending?: () => void,
): Promise<SocialSignInResult> {
  if (!socialSignInAvailable(provider)) return { kind: "unavailable" };
  const token = provider === "apple" ? await appleToken() : await googleToken();
  if (token.kind !== "token") return token;
  onSending?.();
  const result = await sendToken(provider, token);
  if (
    provider === "apple" &&
    result.kind === "success" &&
    typeof token.authorizationCode === "string"
  ) {
    await sendAppleAuthorization(token.authorizationCode);
  }
  return result;
}

/**
 * Apple 토큰 취소에 쓸 코드를 서버에 넘긴다 (F3-13, api-v3 3.2 `{ ok: true, stored }`).
 * 실패(네트워크, 400·403, 시간 초과)해도 무시한다. 다음 Apple 로그인 때 새 코드로 다시 보낸다.
 * 계정 지우기의 본인 확인(31.10)도 이 길을 지나므로, 지우기 요청보다 먼저 서버에 닿게 기다린다.
 */
async function sendAppleAuthorization(code: string): Promise<void> {
  await requestApi<{ ok: true }>("/api/me/apple-authorization", {
    method: "POST",
    body: { code },
  });
}
