import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Alert, type AlertButton, Dimensions } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { webDataStoreFake } from "../testing/web-data-store-fake";
import type { TodayTimelineEntry } from "../widget/build-today-timeline";

// F3-01 (design-v3 31.2~31.4·31.7·31.8, 34.2 로그아웃). 로그인 라이브러리는 testing/auth-client-mock.ts의 대역이다.

jest.mock("expo-file-system", () => {
  const files = new Map<string, string>();
  class File {
    private readonly path: string;
    constructor(directory: string, name: string) {
      this.path = `${directory}/${name}`;
    }
    get exists() {
      return files.has(this.path);
    }
    create() {
      files.set(this.path, "");
    }
    textSync() {
      return files.get(this.path) ?? "";
    }
    writeSync(text: string) {
      files.set(this.path, text);
    }
    delete() {
      files.delete(this.path);
    }
  }
  return { File, Paths: { document: "doc" }, __files: files };
});
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: true,
    widgets: true,
  },
}));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));

type FakeAuth = {
  cookie: string;
  signInError: { status: number; code?: string } | null;
  signInRetryAfter: string | null;
  changePasswordError: { status: number; code?: string } | null;
  signOutCalls: number;
  signInBodies: unknown[];
};
const { fakeAuth, authClient } = jest.requireMock<{
  fakeAuth: FakeAuth;
  authClient: {
    signIn: { email: jest.Mock | ((...args: never[]) => unknown) };
    signOut: () => Promise<unknown>;
  };
}>("./auth-client");
const { knownStatus } = jest.requireMock<{
  knownStatus: { value: string | null };
}>("./known-status-storage");
const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");
const { __state: widgets } = jest.requireMock<{
  __state: { timelines: TodayTimelineEntry[][] };
}>("expo-widgets");
const { __state: notifications, cancelAllScheduledNotificationsAsync } =
  jest.requireMock<{
    __state: { permission: string; scheduled: unknown[] };
    cancelAllScheduledNotificationsAsync: jest.Mock;
  }>("expo-notifications");

const APP_DIR = "./src/app";
let server: FakeServer;
let alertSpy: jest.SpyInstance;

function useServer() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
}

function signedOut() {
  fakeAuth.cookie = "";
  knownStatus.value = null;
}

async function pressAlertButton(text: string) {
  const buttons = (alertSpy.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  const button = buttons.find((item) => item.text === text);
  await act(async () => button?.onPress?.());
}

async function signInWith(email: string, password: string) {
  await fireEvent.press(
    screen.getByRole("button", { name: "이메일로 로그인" }),
  );
  await fireEvent.changeText(await screen.findByTestId("sign-in-email"), email);
  await fireEvent.changeText(screen.getByTestId("sign-in-password"), password);
  await fireEvent(screen.getByTestId("sign-in-password"), "submitEditing");
}

beforeEach(() => {
  jest.clearAllMocks();
  storedFiles.clear();
  webDataStoreFake.reset();
  widgets.timelines.length = 0;
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => alertSpy.mockRestore());

describe("F3-01 1번 로그인 안 된 앱", () => {
  it("로그인 첫 화면이 서버를 부르지 않고 보이고 탭 화면은 없다", async () => {
    useServer();
    signedOut();
    await renderRouter(APP_DIR);

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(screen.getByText("집밥")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "초대받은 사람만 쓰는 식단 앱입니다. 처음이면 신청하고, 심바가 승인하면 바로 쓸 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-screen")).toBeNull();
    expect(server.calls).toEqual([]);
  });
});

describe("31.3 앱 아이콘 크기 (창 높이와 글자 배율, 모서리 = 크기 × 0.2237)", () => {
  const original = {
    window: Dimensions.get("window"),
    screen: Dimensions.get("screen"),
  };

  function setWindow(height: number, fontScale: number) {
    Dimensions.set({
      window: { ...original.window, height, fontScale },
      screen: { ...original.screen, height, fontScale },
    });
  }

  afterEach(() => Dimensions.set(original));

  it.each([
    ["큰 화면 (17 Pro Max 956)", 956, 1, 112],
    ["경계: 높이 700", 700, 1, 112],
    ["높이 699", 699, 1, 80],
    ["작은 화면 (SE 667)", 667, 1, 80],
    ["큰 글자 1.5, 큰 화면", 956, 1.5, 64],
    ["큰 글자 AX5, 작은 화면", 667, 3.1, 64],
    ["글자 1.4, 큰 화면", 956, 1.4, 112],
  ])("%s → %d", async (_name, height, fontScale, expected) => {
    useServer();
    signedOut();
    setWindow(height, fontScale);
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");

    const icon = screen.getByTestId("app-icon-mark", {
      includeHiddenElements: true,
    });
    expect(icon).toHaveStyle({
      width: expected,
      height: expected,
      borderRadius: expected * 0.2237,
    });
  });

  it("창 높이가 바뀌면 다시 정한다 (112 → 80)", async () => {
    useServer();
    signedOut();
    setWindow(956, 1);
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");
    expect(
      screen.getByTestId("app-icon-mark", { includeHiddenElements: true }),
    ).toHaveStyle({ width: 112 });

    await act(async () => setWindow(644, 1));

    expect(
      screen.getByTestId("app-icon-mark", { includeHiddenElements: true }),
    ).toHaveStyle({ width: 80 });
  });

  it.each([
    ["기본 글자: 가운데", 1, true],
    ["큰 글자: 단추 아래로 옮겨 왼쪽 정렬 (31.12)", 3.1, false],
  ])("설명 정렬, %s", async (_name, fontScale, centered) => {
    useServer();
    signedOut();
    setWindow(667, fontScale);
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");

    const description = screen.getByText(/^초대받은 사람만 쓰는 식단 앱입니다/);
    if (centered) {
      expect(description).toHaveStyle({ textAlign: "center" });
    } else {
      expect(description).not.toHaveStyle({ textAlign: "center" });
    }
    expect(screen.getByText("집밥")).toHaveStyle({ textAlign: "center" });
  });
});

describe("F3-01 2·3번 이메일 로그인과 결과 문구 (31.4)", () => {
  it("두 칸이 차야 로그인이고, 성공하면 /api/me로 상태를 읽어 탭 화면이 열리고 상태를 기억한다", async () => {
    useServer();
    signedOut();
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");

    await signInWith(" Simba@Example.com ", "correct-password");

    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(fakeAuth.signInBodies[0]).toEqual({
      email: "Simba@Example.com",
      password: "correct-password",
    });
    expect(server.calls).toContain("GET /api/me");
    expect(knownStatus.value).toBe("approved");
  });

  it.each([
    [
      "틀린 비밀번호",
      { status: 401, code: "INVALID_EMAIL_OR_PASSWORD" },
      null,
      "이메일 또는 비밀번호가 맞지 않습니다. Apple이나 Google로 신청했다면 그 방법으로 로그인해 주세요.",
    ],
    [
      "너무 많은 시도 (남은 90초 → 2분)",
      { status: 429 },
      "90",
      "로그인 시도가 너무 많습니다. 2분 뒤 다시 해 주세요.",
    ],
    [
      "서버 오류",
      { status: 500 },
      null,
      "로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    ],
  ])("%s", async (_name, error, retryAfter, text) => {
    useServer();
    signedOut();
    fakeAuth.signInError = error;
    fakeAuth.signInRetryAfter = retryAfter;
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");

    await signInWith("simba@example.com", "wrong-password");

    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.queryByTestId("plan-screen")).toBeNull();
    const password = screen.getByTestId("sign-in-password");
    expect(password.props.value).toBe(
      error.status === 401 ? "" : "wrong-password",
    );
  });

  it("서버에 닿지 못하면 인터넷 연결 문구이고 '맞지 않습니다'가 아니다 (F3-01 3번)", async () => {
    useServer();
    signedOut();
    const original = authClient.signIn.email;
    authClient.signIn.email = async () => {
      throw new TypeError("Network request failed");
    };
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");

    await signInWith("simba@example.com", "password1");

    expect(
      await screen.findByText(
        "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/맞지 않습니다/)).toBeNull();
    authClient.signIn.email = original;
  });
});

describe("F3-01 4번 로그인된 앱에서 서버가 '로그인 안 됨' (31.7)", () => {
  it.each([
    [
      "approved",
      "로그인이 끝나 다시 로그인해야 합니다. 저장하지 않은 입력은 사라졌습니다.",
    ],
    [
      "pending",
      "신청이 받아들여지지 않아 신청 정보를 지웠습니다. 다시 신청할 수 있습니다.",
    ],
  ])("마지막으로 안 상태 %s → 로그인 첫 화면 + 안내", async (status, text) => {
    useServer();
    knownStatus.value = status;
    server.unauthenticated = true;
    await renderRouter(APP_DIR);

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(knownStatus.value).toBeNull();
  });
});

describe("F3-01 5·6번 로그아웃 (34.2)과 다른 계정", () => {
  it("내 계정 → 로그아웃 확인 → 위젯은 '받지 못함', 예약 알림 취소, 기억한 값 지움, 로그인 첫 화면", async () => {
    useServer();
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await renderRouter(APP_DIR);
    await screen.findByTestId("plan-screen");
    await act(async () => router.push("/settings/account"));
    await screen.findByTestId("account-screen");
    expect(screen.getByText("이메일 · simba@example.com")).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId("account-sign-out"));
    expect(alertSpy.mock.calls.at(-1)?.[0]).toBe("로그아웃할까요?");
    await pressAlertButton("로그아웃");

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(fakeAuth.signOutCalls).toBe(1);
    expect(fakeAuth.cookie).toBe("jipbap.session_token=test");
    expect(cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(notifications.scheduled).toEqual([]);
    const last = widgets.timelines.at(-1)?.[0]?.props.content;
    expect(last).toMatchObject({ kind: "unknown" });
    expect(knownStatus.value).toBeNull();
    // 31.3에 안내는 없다
    expect(screen.queryByText(/로그인이 끝나/)).toBeNull();
  });

  it("X로 본 식단은 로그아웃 뒤 Y로 로그인하면 남지 않는다 (서버 데이터 캐시를 비운다)", async () => {
    useServer();
    server.weeks["2026-11-30"] = { status: "confirmed" };
    await renderRouter(APP_DIR);
    await screen.findByText("이번 주 · 확정됨");
    await act(async () => router.push("/settings/account"));
    await fireEvent.press(await screen.findByTestId("account-sign-out"));
    await pressAlertButton("로그아웃");
    await screen.findByTestId("login-screen");

    // Y의 서버: 식단 없음
    delete server.weeks["2026-11-30"];
    server.me = { ...server.me, name: "Y", email: "y@example.com" };
    await signInWith("y@example.com", "password-y");

    expect(await screen.findByText("이번 주 · 식단 없음")).toBeOnTheScreen();
    expect(screen.queryByText("이번 주 · 확정됨")).toBeNull();
  });
});

describe("F3-47 4·5번 앱 안 쿠팡 로그인 지우기 (design-v3 54.10, 팀 기본값 14)", () => {
  const AUTO_CART_STATE_FILE = "doc/auto-cart-state.json";

  async function signOutFromAccount() {
    await renderRouter(APP_DIR);
    await screen.findByTestId("plan-screen");
    await act(async () => router.push("/settings/account"));
    await fireEvent.press(await screen.findByTestId("account-sign-out"));
  }

  it("자동 담기가 켜진 사람: 경고창에 쿠팡 로그인 문장, 로그아웃하면 웹뷰 저장소 전부와 기억한 상태를 지운다", async () => {
    useServer();
    storedFiles.set(AUTO_CART_STATE_FILE, JSON.stringify("on"));
    webDataStoreFake.signInToCoupang(); // X가 쿠팡에 로그인해 둔 웹뷰
    await signOutFromAccount();

    expect(alertSpy.mock.calls.at(-1)?.slice(0, 2)).toEqual([
      "로그아웃할까요?",
      "이 아이폰의 위젯 내용과 예약한 알림, 앱 안 쿠팡 로그인이 지워집니다. 데이터는 서버에 남아 다시 로그인하면 그대로입니다.",
    ]);
    await pressAlertButton("로그아웃");
    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(webDataStoreFake.clearCalls).toBe(1);
    expect(webDataStoreFake.cookies).toHaveLength(0);
    expect(storedFiles.has(AUTO_CART_STATE_FILE)).toBe(false);
  });

  it("동의 전(consent_required)도 켜진 사람의 문장", async () => {
    useServer();
    storedFiles.set(AUTO_CART_STATE_FILE, JSON.stringify("consent_required"));
    await signOutFromAccount();
    expect(alertSpy.mock.calls.at(-1)?.[1]).toMatch(/앱 안 쿠팡 로그인이/);
  });

  it.each([
    ["꺼진 사람(off)", JSON.stringify("off")],
    ["읽은 적 없음(심사용 계정·옛 서버)", null],
  ])("%s: 지금 문장 그대로지만 지우기는 똑같이 한다", async (_, stored) => {
    useServer();
    if (stored !== null) storedFiles.set(AUTO_CART_STATE_FILE, stored);
    await signOutFromAccount();

    expect(alertSpy.mock.calls.at(-1)?.[1]).toBe(
      "이 아이폰의 위젯 내용과 예약한 알림이 지워집니다. 데이터는 서버에 남아 다시 로그인하면 그대로입니다.",
    );
    await pressAlertButton("로그아웃");
    await screen.findByTestId("login-screen");
    expect(webDataStoreFake.clearCalls).toBe(1);
  });

  it("5번 인터넷이 없어 서버 로그아웃이 실패해도 웹뷰 저장소는 지운다", async () => {
    useServer();
    webDataStoreFake.signInToCoupang();
    jest
      .spyOn(authClient, "signOut")
      .mockRejectedValueOnce(new TypeError("Network request failed"));
    await signOutFromAccount();
    await pressAlertButton("로그아웃");

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(webDataStoreFake.cookies).toHaveLength(0);
  });

  it("지우기가 실패해도 로그아웃은 끝난다 (로그아웃할 길이 늘 있어야 한다)", async () => {
    useServer();
    webDataStoreFake.fail = true;
    await signOutFromAccount();
    await pressAlertButton("로그아웃");
    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(webDataStoreFake.clearCalls).toBe(1);
  });

  it("모듈이 없는 옛 빌드(웹뷰도 없음)에서는 부르지 않고 로그아웃한다", async () => {
    useServer();
    webDataStoreFake.uninstall();
    await signOutFromAccount();
    await pressAlertButton("로그아웃");
    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(webDataStoreFake.clearCalls).toBe(0);
  });

  it("X가 로그아웃한 뒤 Y로 로그인하면 웹뷰 쿠키가 0개다", async () => {
    useServer();
    storedFiles.set(AUTO_CART_STATE_FILE, JSON.stringify("on"));
    webDataStoreFake.signInToCoupang();
    await signOutFromAccount();
    await pressAlertButton("로그아웃");
    await screen.findByTestId("login-screen");
    server.me = { ...server.me, name: "Y", email: "y@example.com" };
    await signInWith("y@example.com", "password-y");
    await screen.findByTestId("plan-screen");
    expect(webDataStoreFake.cookies).toHaveLength(0);
    expect(storedFiles.has(AUTO_CART_STATE_FILE)).toBe(false);
  });
});

describe("31.2 내 상태를 읽지 못함", () => {
  it("세션은 있고 상태를 모르는데 /api/me가 실패하면 오류 화면과 로그아웃", async () => {
    useServer();
    knownStatus.value = null;
    server.hold = new Promise(() => {});
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    await renderRouter(APP_DIR);

    expect(await screen.findByTestId("me-failed-screen")).toBeOnTheScreen();
    expect(screen.getByText("화면을 불러오지 못했습니다")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "로그아웃" }));
    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
  });
});

describe("31.8 임시 비밀번호로 로그인하면 새 비밀번호", () => {
  it("탭 화면 대신 새 비밀번호 화면, 방금 친 임시 비밀번호가 채워지고 앱이 먼저 검사한다", async () => {
    useServer();
    signedOut();
    server.me = { ...server.me, mustChangePassword: true };
    await renderRouter(APP_DIR);
    await screen.findByTestId("login-screen");
    await signInWith("simba@example.com", "temp-1234");

    expect(await screen.findByTestId("new-password-screen")).toBeOnTheScreen();
    expect(screen.getByLabelText("임시 비밀번호").props.value).toBe(
      "temp-1234",
    );
    expect(screen.queryByTestId("plan-screen")).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText("새 비밀번호 (8자 이상)"),
      "short",
    );
    await fireEvent(
      screen.getByLabelText("새 비밀번호 (8자 이상)"),
      "submitEditing",
    );
    await waitFor(() =>
      expect(screen.queryByText(/8자 이상이어야/)).toBeNull(),
    );
  });
});

describe("F3-05 계정 삭제 (34.2, 31.10)", () => {
  let promptSpy: jest.SpyInstance;
  beforeEach(() => {
    promptSpy = jest.spyOn(Alert, "prompt").mockImplementation(() => {});
  });
  afterEach(() => promptSpy.mockRestore());

  async function openAccount() {
    await renderRouter(APP_DIR);
    await screen.findByTestId("plan-screen");
    await act(async () => router.push("/settings/account"));
    await screen.findByTestId("account-screen");
  }

  async function pressPromptButton(text: string, value: string) {
    const buttons = (promptSpy.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
    await act(async () =>
      (
        buttons.find((b) => b.text === text)?.onPress as
          | ((v: string) => void)
          | undefined
      )?.(value),
    );
  }

  it("1·2번 내 계정 → 계정 삭제 → 확인 → 비밀번호 → 로그인 화면과 완료 문구, 위젯·알림 지움", async () => {
    useServer();
    server.me = { ...server.me, role: "user" };
    await openAccount();
    await fireEvent.press(screen.getByTestId("account-delete"));
    expect(alertSpy.mock.calls.at(-1)?.[0]).toBe("계정을 지울까요?");
    await pressAlertButton("지우기");
    expect(promptSpy.mock.calls.at(-1)?.[0]).toBe("비밀번호 확인");
    await pressPromptButton("지우기", "my-password");

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(
      screen.getByText("계정과 모든 데이터를 지웠습니다."),
    ).toBeOnTheScreen();
    expect(cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(widgets.timelines.at(-1)?.[0]?.props.content).toMatchObject({
      kind: "unknown",
    });
    // F3-47 4번: 계정 삭제 때도 앱 안 쿠팡 웹뷰 저장소를 지운다
    expect(webDataStoreFake.clearCalls).toBe(1);
  });

  it("3번 확인 창에서 취소하면 그대로", async () => {
    useServer();
    await openAccount();
    await fireEvent.press(screen.getByTestId("account-delete"));
    await pressAlertButton("취소");
    expect(promptSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("account-screen")).toBeOnTheScreen();
  });

  it("4번 오프라인: 지워진 것처럼 보이지 않고 실패 문구, 로그인 그대로", async () => {
    useServer();
    server.me = { ...server.me, role: "user" };
    (fakeAuth as unknown as { deleteUserError: unknown }).deleteUserError = {
      status: 0,
    };
    await openAccount();
    await fireEvent.press(screen.getByTestId("account-delete"));
    await pressAlertButton("지우기");
    await pressPromptButton("지우기", "my-password");

    expect(
      await screen.findByText(
        "서버에 연결하지 못해 지우지 않았습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("account-screen")).toBeOnTheScreen();
  });

  it("5번 심바 계정은 더 강한 경고와 '그래도 지우기'", async () => {
    useServer();
    await openAccount();
    await fireEvent.press(screen.getByTestId("account-delete"));
    const [title, body, buttons] = alertSpy.mock.calls.at(-1) ?? [];
    expect(title).toBe("관리자 계정을 지울까요?");
    expect(body).toMatch(/^이 계정을 지우면 새 신청을 승인하고/);
    expect((buttons as AlertButton[]).map((b) => b.text)).toEqual([
      "취소",
      "그래도 지우기",
    ]);
  });
});
