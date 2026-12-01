/**
 * 로그인 라이브러리 클라이언트의 테스트 대역 (jest.config.js setupFilesAfterEnv).
 * 실제 클라이언트(better-auth)는 서버 주소로 요청을 보내므로, 화면 테스트는 이 대역으로 바꾼다.
 * 기본은 "승인된 사람이 로그인한 아이폰"이다: 세션 쿠키가 있고, 가짜 서버의 /api/me가 approved를 준다.
 * 로그인 화면 테스트는 `fakeAuth`(jest.requireMock("../auth/auth-client").fakeAuth)의 값을 바꿔 쓴다.
 */
type MockFetchError = {
  status: number;
  code?: string;
  errors?: unknown;
} | null;

type MockOptions = {
  onResponse?: (context: { response: Response }) => void;
};

jest.mock("../auth/auth-client", () => {
  const { setSessionCookieSource } = jest.requireActual<
    typeof import("../api/session-link")
  >("../api/session-link");

  const fakeAuth = {
    cookie: "jipbap.session_token=test",
    /** 이메일 로그인 결과. 성공이면 쿠키를 넣는다 */
    signInError: null as MockFetchError,
    signInRetryAfter: null as string | null,
    signUpError: null as MockFetchError,
    changePasswordError: null as MockFetchError,
    deleteUserError: null as MockFetchError,
    signOutCalls: 0,
    signInBodies: [] as unknown[],
    signUpBodies: [] as unknown[],
    /** Apple·Google 로그인(서버 쪽) 결과. 성공이면 쿠키를 넣는다 */
    socialError: null as MockFetchError,
    socialBodies: [] as unknown[],
    reset() {
      fakeAuth.cookie = "jipbap.session_token=test";
      fakeAuth.signInError = null;
      fakeAuth.signInRetryAfter = null;
      fakeAuth.signUpError = null;
      fakeAuth.changePasswordError = null;
      fakeAuth.deleteUserError = null;
      fakeAuth.signOutCalls = 0;
      fakeAuth.signInBodies = [];
      fakeAuth.signUpBodies = [];
      fakeAuth.socialError = null;
      fakeAuth.socialBodies = [];
    },
  };

  function respond(
    error: MockFetchError,
    options?: MockOptions,
    retryAfter?: string | null,
  ) {
    options?.onResponse?.({
      response: new Response(null, {
        status: error === null ? 200 : error.status,
        headers: retryAfter ? { "X-Retry-After": retryAfter } : {},
      }),
    });
    return { data: error === null ? {} : null, error };
  }

  const authClient = {
    getCookie: () => fakeAuth.cookie,
    signIn: {
      email: async (body: unknown, options?: MockOptions) => {
        fakeAuth.signInBodies.push(body);
        if (fakeAuth.signInError === null) {
          fakeAuth.cookie = "jipbap.session_token=signed-in";
        }
        return respond(
          fakeAuth.signInError,
          options,
          fakeAuth.signInRetryAfter,
        );
      },
      social: async (body: unknown, options?: MockOptions) => {
        fakeAuth.socialBodies.push(body);
        if (fakeAuth.socialError === null) {
          fakeAuth.cookie = "jipbap.session_token=social";
        }
        return respond(fakeAuth.socialError, options);
      },
    },
    $fetch: async (path: string, options: MockOptions & { body?: unknown }) => {
      if (path === "/sign-up/email") {
        fakeAuth.signUpBodies.push(options.body);
        if (fakeAuth.signUpError === null) {
          fakeAuth.cookie = "jipbap.session_token=applied";
        }
        return respond(fakeAuth.signUpError, options);
      }
      return { data: null, error: { status: 404 } };
    },
    changePassword: async () => respond(fakeAuth.changePasswordError),
    deleteUser: async () => respond(fakeAuth.deleteUserError),
    signOut: async () => {
      fakeAuth.signOutCalls += 1;
      return { data: {}, error: null };
    },
  };

  setSessionCookieSource(async () => fakeAuth.cookie);
  return { authClient, fakeAuth };
});

/**
 * 마지막으로 안 상태 (design-v3 31.2). 기본은 approved라 앱을 열면 /api/me를 기다리지 않고 바로 탭 화면이다.
 * 로그인 화면 테스트는 `knownStatus`(jest.requireMock("../auth/known-status-storage").knownStatus)를 바꾼다.
 */
jest.mock("../auth/known-status-storage", () => {
  const knownStatus = { value: "approved" as string | null };
  return {
    knownStatus,
    readKnownStatus: () => knownStatus.value,
    writeKnownStatus: (status: string) => {
      knownStatus.value = status;
    },
    clearKnownStatus: () => {
      knownStatus.value = null;
    },
  };
});

beforeEach(() => {
  jest.requireMock<{ knownStatus: { value: string | null } }>(
    "../auth/known-status-storage",
  ).knownStatus.value = "approved";
  jest
    .requireMock<{ fakeAuth: { reset: () => void } }>("../auth/auth-client")
    .fakeAuth.reset();
});
