import { haptic } from "../theme/tokens";
import { AppleSignInButton } from "./apple-sign-in-button";
import { useAuth } from "./auth-context";
import {
  invalidSocialToken,
  OAUTH_LINK_ERROR,
  OFFLINE,
  providerUnavailable,
  SIGN_IN_FAILED,
  SIGNING_IN,
  type SocialProvider,
  socialSystemFailed,
  tooManyAttempts,
} from "./auth-messages";
import { GoogleSignInButton } from "./google-sign-in-button";
import type { SocialSignInResult } from "./social-sign-in";
import { socialSignInAvailable } from "./social-sign-in";

type SocialSignInButtonsProps = {
  /** 로그인 단추 셋이 맞추는 높이 (31.3: 셋 중 가장 높아야 하는 단추의 높이) */
  buttonHeight: number;
  /** Google 단추가 내용만으로 가질 높이 (큰 글자에서 셋 중 가장 높아질 수 있다) */
  onGoogleHeight: (height: number) => void;
  disabled: boolean;
  /** 시스템 창이 토큰을 주고 서버에 보내기 시작할 때: 단추 덩어리 맨 위 진행 알림 줄 */
  onStart: (progressText: string) => void;
  /** 끝났을 때: 실패 문구(없으면 null, 창을 닫았을 때도 null) */
  onFinish: (failure: string | null) => void;
};

/** 31.3 결과 문구 표. 성공·취소·이 빌드에 없음은 문구가 없다 */
function failureText(
  provider: SocialProvider,
  result: SocialSignInResult,
): string | null {
  switch (result.kind) {
    case "success":
    case "canceled":
    case "unavailable":
      return null;
    case "offline":
      return OFFLINE;
    case "too-many":
      return tooManyAttempts(result.retryAfterSeconds, "로그인 시도");
    case "provider-unavailable":
      return providerUnavailable(provider);
    case "link-error":
      return OAUTH_LINK_ERROR;
    case "invalid-token":
      return invalidSocialToken(provider);
    case "system-failed":
      return socialSystemFailed(provider);
    case "failed":
      return SIGN_IN_FAILED;
  }
}

/**
 * 로그인 첫 화면의 Apple·Google 단추 (design-v3 31.3, F3-02·F3-03). 그 네이티브가 든 빌드에서만 보인다.
 * 성공하면 AuthProvider가 /api/me를 읽어 31.2 표대로 화면을 바꾼다 (신청서·승인 대기·식단).
 */
export function SocialSignInButtons({
  buttonHeight,
  onGoogleHeight,
  disabled,
  onStart,
  onFinish,
}: SocialSignInButtonsProps) {
  const { signInWithProvider } = useAuth();

  async function start(provider: SocialProvider) {
    const result = await signInWithProvider(provider, () =>
      onStart(SIGNING_IN),
    );
    const failure = failureText(provider, result);
    if (failure !== null) haptic.error();
    onFinish(failure);
  }

  return (
    <>
      {socialSignInAvailable("apple") && (
        <AppleSignInButton
          height={buttonHeight}
          disabled={disabled}
          onPress={() => void start("apple")}
        />
      )}
      {socialSignInAvailable("google") && (
        <GoogleSignInButton
          height={buttonHeight}
          onNaturalHeight={onGoogleHeight}
          disabled={disabled}
          onPress={() => void start("google")}
        />
      )}
    </>
  );
}
