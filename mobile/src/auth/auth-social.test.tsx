import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import type { FakeServer } from "../testing/fake-server";
import { createFakeServer, installFakeServer } from "../testing/fake-server";

// F3-02·F3-03 (design-v3 31.3 Apple·Google 결과 문구). 시스템 창(Apple·Google 라이브러리)과 로그인 라이브러리는 대역이다.
// 실제 Apple·Google 계정으로 되는지는 새 빌드의 실기기에서 확인한다 (F3-02 4번).

jest.mock("expo-file-system", () => ({
  File: class {
    get exists() {
      return false;
    }
    create() {}
    textSync() {
      return "";
    }
    writeSync() {}
  },
  Paths: { document: "doc" },
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    appleSignIn: true,
    googleSignIn: true,
  },
}));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));
jest.mock("expo-apple-authentication", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    signInAsync: jest.fn(),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
    // 시스템 단추 대역: 시스템이 붙이는 이름 그대로
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Apple로 계속하기"
        onPress={onPress}
      >
        <Text>Apple로 계속하기</Text>
      </Pressable>
    ),
  };
});
jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(async () => null),
  },
  statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED" },
}));

type FakeAuth = {
  cookie: string;
  socialError: { status: number; code?: string } | null;
  socialBodies: unknown[];
};
const { fakeAuth } = jest.requireMock<{ fakeAuth: FakeAuth }>("./auth-client");
const { knownStatus } = jest.requireMock<{
  knownStatus: { value: string | null };
}>("./known-status-storage");
const apple = jest.requireMock<{ signInAsync: jest.Mock }>(
  "expo-apple-authentication",
);
const google = jest.requireMock<{
  GoogleSignin: { signIn: jest.Mock; configure: jest.Mock };
}>("@react-native-google-signin/google-signin");
const haptics = jest.requireMock<{ notificationAsync: jest.Mock }>(
  "expo-haptics",
);

const APP_DIR = "./src/app";
let server: FakeServer;

async function openLogin() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
  fakeAuth.cookie = "";
  knownStatus.value = null;
  await renderRouter(APP_DIR);
  await screen.findByTestId("login-screen");
}

function appleGives() {
  apple.signInAsync.mockResolvedValue({
    identityToken: "apple-id-token",
    fullName: { givenName: "길동", familyName: "홍" },
  });
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = "ios-client.apps";
  apple.signInAsync.mockReset();
  google.GoogleSignin.signIn.mockReset();
  haptics.notificationAsync.mockClear();
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
});

describe("31.3 단추 순서", () => {
  it("Apple → Google → 이메일로 로그인 → 이메일로 신청하기", async () => {
    await openLogin();
    const labels = screen
      .getAllByRole("button")
      .map((button) => button.props.accessibilityLabel as string | undefined);
    const order = [
      "Apple로 계속하기",
      "Google로 계속하기",
      "이메일로 로그인",
      "이메일로 신청하기",
    ].map((label) => labels.indexOf(label));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("Google iOS 클라이언트 ID가 없는 빌드는 Google 단추를 숨긴다", async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    await openLogin();
    expect(
      screen.queryByRole("button", { name: "Google로 계속하기" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    ).toBeOnTheScreen();
  });
});

describe("F3-02 1번 Apple로 계속하기 → /api/me 상태대로", () => {
  it("처음이면(incomplete) 신청서. 서버에 ID 토큰과 Apple이 준 이름을 보낸다", async () => {
    await openLogin();
    appleGives();
    server.me = {
      ...server.me,
      name: "길동 홍",
      status: "incomplete",
      role: "user",
      providers: ["apple"],
    };
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );

    expect(await screen.findByTestId("application-screen")).toBeOnTheScreen();
    expect(fakeAuth.socialBodies[0]).toEqual({
      provider: "apple",
      idToken: {
        token: "apple-id-token",
        user: { name: { firstName: "길동", lastName: "홍" } },
      },
    });
  });

  it("신청자면 승인 대기", async () => {
    await openLogin();
    appleGives();
    server.me = { ...server.me, status: "pending", role: "user" };
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );
    expect(await screen.findByTestId("pending-screen")).toBeOnTheScreen();
  });

  it("승인된 계정이면 식단", async () => {
    await openLogin();
    appleGives();
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );
    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
  });
});

describe("F3-02 2·3번 실패와 취소 (31.3 결과 문구)", () => {
  it("창을 닫으면 문구도 진동도 없고 서버에 보내지 않는다", async () => {
    await openLogin();
    apple.signInAsync.mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );
    await act(async () => {});

    expect(screen.getByTestId("login-screen")).toBeOnTheScreen();
    expect(screen.queryByText(/로그인하지 못했습니다/)).toBeNull();
    expect(fakeAuth.socialBodies).toEqual([]);
    expect(haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it.each([
    [
      "오프라인",
      { status: 0 },
      "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
    ],
    [
      "503 PROVIDER_UNAVAILABLE",
      { status: 503, code: "PROVIDER_UNAVAILABLE" },
      "지금은 Apple로 로그인할 수 없습니다. 다른 방법으로 로그인해 주세요.",
    ],
    [
      "401 OAUTH_LINK_ERROR",
      { status: 401, code: "OAUTH_LINK_ERROR" },
      "이 이메일로 이미 신청한 계정이 있습니다. 처음에 쓴 방법으로 로그인해 주세요.",
    ],
    [
      "401 INVALID_TOKEN",
      { status: 401, code: "INVALID_TOKEN" },
      "Apple 로그인을 확인하지 못했습니다. 다시 시도해 주세요.",
    ],
    [
      "500",
      { status: 500 },
      "로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    ],
  ])(
    "%s → 알림 줄 문구와 진동 error, 로그인 화면 그대로",
    async (_name, error, text) => {
      await openLogin();
      appleGives();
      fakeAuth.socialError = error;
      await fireEvent.press(
        screen.getByRole("button", { name: "Apple로 계속하기" }),
      );

      expect(await screen.findByText(text)).toBeOnTheScreen();
      expect(screen.getByTestId("login-screen")).toBeOnTheScreen();
      expect(haptics.notificationAsync).toHaveBeenCalledWith("e");
    },
  );

  it("Apple 창 자체가 실패하면 아이폰 설정 안내", async () => {
    await openLogin();
    apple.signInAsync.mockRejectedValue({ code: "ERR_REQUEST_UNKNOWN" });
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );
    expect(
      await screen.findByText(
        "Apple로 로그인하지 못했습니다. 아이폰 설정에서 Apple 계정에 로그인되어 있는지 확인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-03 Google로 계속하기", () => {
  it("iOS 클라이언트 ID로 설정하고, 받은 ID 토큰을 보내 상태대로 간다", async () => {
    await openLogin();
    google.GoogleSignin.signIn.mockResolvedValue({
      type: "success",
      data: { idToken: "google-id-token" },
    });
    server.me = { ...server.me, status: "pending", role: "user" };
    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(await screen.findByTestId("pending-screen")).toBeOnTheScreen();
    expect(google.GoogleSignin.configure).toHaveBeenCalledWith({
      iosClientId: "ios-client.apps",
    });
    expect(fakeAuth.socialBodies[0]).toEqual({
      provider: "google",
      idToken: { token: "google-id-token" },
    });
  });

  it("창을 닫으면(cancelled) 로그인 화면 그대로, 문구 없음", async () => {
    await openLogin();
    google.GoogleSignin.signIn.mockResolvedValue({
      type: "cancelled",
      data: null,
    });
    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );
    await act(async () => {});
    expect(screen.getByTestId("login-screen")).toBeOnTheScreen();
    expect(fakeAuth.socialBodies).toEqual([]);
    expect(haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("503이면 Google로 바꾼 문구", async () => {
    await openLogin();
    google.GoogleSignin.signIn.mockResolvedValue({
      type: "success",
      data: { idToken: "google-id-token" },
    });
    fakeAuth.socialError = { status: 503, code: "PROVIDER_UNAVAILABLE" };
    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );
    expect(
      await screen.findByText(
        "지금은 Google로 로그인할 수 없습니다. 다른 방법으로 로그인해 주세요.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("F3-13 Apple authorizationCode 보내기 (api-v3 3.2)", () => {
  function appleGivesCode(code: string | null) {
    apple.signInAsync.mockResolvedValue({
      identityToken: "apple-id-token",
      authorizationCode: code,
      fullName: null,
    });
  }

  it("로그인으로 세션이 생긴 뒤 { code }를 세션 쿠키와 함께 보내고, 기록(로그)에 남기지 않는다", async () => {
    const logs = (["log", "info", "warn", "error"] as const).map((name) =>
      jest.spyOn(console, name),
    );
    await openLogin();
    appleGivesCode("apple-auth-code");
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );

    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(server.appleAuthorizationCodes).toEqual(["apple-auth-code"]);
    const sent = (globalThis.fetch as jest.Mock).mock.calls.find(([input]) =>
      String(input).endsWith("/api/me/apple-authorization"),
    );
    expect(sent?.[1]?.headers?.Cookie).toBe("jipbap.session_token=social");
    // 로그인(세션)이 먼저, /api/me로 다음 화면을 정하기 전에 보낸다
    expect(
      server.calls.indexOf("POST /api/me/apple-authorization"),
    ).toBeLessThan(server.calls.indexOf("GET /api/me"));
    for (const spy of logs) {
      for (const args of spy.mock.calls) {
        expect(JSON.stringify(args)).not.toContain("apple-auth-code");
      }
      spy.mockRestore();
    }
  });

  it.each([
    ["서버 오류 500", "fail"],
    ["서버에 닿지 못함", "network"],
  ] as const)(
    "%s여도 다음 화면으로 가고 문구·진동이 없다",
    async (_name, reply) => {
      await openLogin();
      server.appleAuthorizationReply = reply;
      server.me = { ...server.me, status: "pending", role: "user" };
      appleGivesCode("apple-auth-code");
      await fireEvent.press(
        screen.getByRole("button", { name: "Apple로 계속하기" }),
      );

      expect(await screen.findByTestId("pending-screen")).toBeOnTheScreen();
      expect(server.appleAuthorizationCodes).toEqual(["apple-auth-code"]);
      expect(haptics.notificationAsync).not.toHaveBeenCalled();
    },
  );

  it("Apple이 code를 주지 않으면(null) 보내지 않고 로그인은 된다", async () => {
    await openLogin();
    appleGivesCode(null);
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );

    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(server.calls).not.toContain("POST /api/me/apple-authorization");
  });

  it("로그인이 서버에서 거절되면 보내지 않는다", async () => {
    await openLogin();
    appleGivesCode("apple-auth-code");
    fakeAuth.socialError = { status: 401, code: "INVALID_TOKEN" };
    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );

    expect(
      await screen.findByText(
        "Apple 로그인을 확인하지 못했습니다. 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(server.calls).not.toContain("POST /api/me/apple-authorization");
  });

  it("Google 로그인은 보내지 않는다 (F3-13 5번)", async () => {
    await openLogin();
    google.GoogleSignin.signIn.mockResolvedValue({
      type: "success",
      data: { idToken: "google-id-token" },
    });
    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(server.calls).not.toContain("POST /api/me/apple-authorization");
  });
});

describe("31.3 로그인 단추 셋의 높이: 셋 중 가장 높아야 하는 것에 맞춘다", () => {
  // 누르는 영역(Pressable) 안의 보이는 바탕에 높이가 붙는다 (FadePressable)
  function face(name: string) {
    const button = screen.getByRole("button", { name });
    return button.children[0] as typeof button;
  }

  function layout(height: number) {
    return { nativeEvent: { layout: { x: 0, y: 0, width: 343, height } } };
  }

  it("큰 글자에서 Google 글자가 여러 줄이면 이메일 단추가 그 높이로 늘고, Google·Apple이 그 높이를 받는다", async () => {
    await openLogin();
    const email = screen.getByTestId("email-sign-in-button");

    // Google 내용(로고·글자 세 줄) 200 + 테두리 1 × 2
    await act(async () =>
      fireEvent(
        screen.getByTestId("google-sign-in-content"),
        "layout",
        layout(200),
      ),
    );
    expect(face("이메일로 로그인")).toHaveStyle({ minHeight: 202 });

    // 이메일 단추가 그 높이로 그려지면 Google 단추도 그 높이
    await act(async () => fireEvent(email, "layout", layout(202)));
    expect(face("Google로 계속하기")).toHaveStyle({
      minHeight: 202,
    });
  });

  it("글자가 다시 작아지면 함께 줄어든다 (보통은 이메일 단추가 정한다, 최소 50)", async () => {
    await openLogin();
    const content = screen.getByTestId("google-sign-in-content");

    await act(async () => fireEvent(content, "layout", layout(200)));
    expect(face("이메일로 로그인")).toHaveStyle({ minHeight: 202 });
    await act(async () => fireEvent(content, "layout", layout(22)));
    expect(face("이메일로 로그인")).toHaveStyle({ minHeight: 50 });

    await act(async () =>
      fireEvent(
        screen.getByTestId("email-sign-in-button"),
        "layout",
        layout(50),
      ),
    );
    expect(face("Google로 계속하기")).toHaveStyle({
      minHeight: 50,
    });
  });
});
