import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { TERMS_VERSION } from "../../../domain/account.ts";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";

// F3-04 (design-v3 31.5·31.6·31.10). 로그인 라이브러리는 testing/auth-client-mock.ts의 대역이다.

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
  nativeAvailability: { symbols: false, expoUi: false },
}));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));

// 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다. 같은 동작을 보통 버튼으로 그린다
jest.mock("./sign-in-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    SignInToolbar: ({
      label,
      busy,
      disabled,
      onPress,
    }: {
      label: string;
      busy: boolean;
      disabled: boolean;
      onPress: () => void;
    }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`막대 ${label}`}
        accessibilityState={{ disabled: disabled || busy, busy }}
        disabled={disabled || busy}
        onPress={onPress}
      >
        <Text>{`막대 ${label}`}</Text>
      </Pressable>
    ),
  };
});

type FakeAuth = {
  cookie: string;
  signUpError: { status: number; code?: string; errors?: unknown } | null;
  deleteUserError: { status: number; code?: string } | null;
  signUpBodies: unknown[];
};
const { fakeAuth } = jest.requireMock<{ fakeAuth: FakeAuth }>("./auth-client");
const { knownStatus } = jest.requireMock<{
  knownStatus: { value: string | null };
}>("./known-status-storage");

const APP_DIR = "./src/app";
let server: FakeServer;
let alertSpy: jest.SpyInstance;
let promptSpy: jest.SpyInstance;

function startServer() {
  server = createFakeServer("2026-12-02");
  installFakeServer(server);
}

async function pressAlertButton(text: string, value?: string) {
  const calls = [...alertSpy.mock.calls, ...promptSpy.mock.calls];
  const last = calls.at(-1);
  const buttons = (last?.[2] ?? []) as AlertButton[];
  const button = buttons.find((item) => item.text === text);
  await act(async () =>
    (button?.onPress as ((value?: string) => void) | undefined)?.(value),
  );
}

async function openEmailApply() {
  fakeAuth.cookie = "";
  knownStatus.value = null;
  await renderRouter(APP_DIR);
  await fireEvent.press(
    await screen.findByRole("button", { name: "이메일로 신청하기" }),
  );
  await screen.findByTestId("application-screen");
}

const apply = () =>
  fireEvent.press(screen.getByRole("button", { name: "막대 신청" }));

beforeEach(() => {
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  promptSpy = jest.spyOn(Alert, "prompt").mockImplementation(() => {});
});

afterEach(() => {
  alertSpy.mockRestore();
  promptSpy.mockRestore();
});

describe("F3-04 1번 신청서를 앱이 먼저 검사한다 (31.5)", () => {
  it("빈 신청서는 칸마다 문구를 한꺼번에 띄우고 서버에 보내지 않는다. 고친 칸의 문구는 바로 사라진다", async () => {
    startServer();
    await openEmailApply();

    await apply();

    for (const text of [
      "이메일을 넣어 주세요.",
      "비밀번호를 넣어 주세요.",
      "심바가 알아볼 이름을 넣어 주세요.",
      "만 14세 이상만 신청할 수 있습니다.",
      "처리방침에 동의해야 신청할 수 있습니다.",
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(fakeAuth.signUpBodies).toEqual([]);

    await fireEvent.changeText(screen.getByTestId("apply-email"), "hong@");
    expect(screen.queryByText("이메일을 넣어 주세요.")).toBeNull();
    await apply();
    expect(
      screen.getByText(
        "이메일 주소 모양이 맞지 않습니다. 예: name@example.com",
      ),
    ).toBeOnTheScreen();
  });

  it("이름 31자, 비밀번호 7자는 그 문구 (입력을 자르지 않는다)", async () => {
    startServer();
    await openEmailApply();
    await fireEvent.changeText(screen.getByTestId("apply-password"), "1234567");
    await fireEvent.changeText(
      screen.getByTestId("apply-name"),
      "가".repeat(31),
    );
    await apply();

    expect(
      screen.getByText("비밀번호는 8자 이상이어야 합니다."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("이름은 30자까지입니다. 지금 31자입니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("apply-name").props.value).toHaveLength(31);
  });
});

async function fillValid() {
  await fireEvent.changeText(
    screen.getByTestId("apply-email"),
    " hong@example.com ",
  );
  await fireEvent.changeText(screen.getByTestId("apply-password"), "password1");
  await fireEvent.changeText(screen.getByTestId("apply-name"), " 홍길동 ");
  await fireEvent.press(
    screen.getByRole("checkbox", { name: "만 14세 이상입니다" }),
  );
  await fireEvent.press(
    screen.getByRole("checkbox", {
      name: "처리방침을 읽었고 가입에 동의합니다",
    }),
  );
}

describe("31.5 새 비밀번호 칸의 안내 글자", () => {
  it("비었을 때 앱이 겹쳐 그리고(VoiceOver는 칸 이름), 입력하면 사라진다", async () => {
    startServer();
    await openEmailApply();
    const field = screen.getByTestId("apply-password");
    expect(field.props.placeholder).toBeUndefined();
    expect(field).toHaveAccessibleName("비밀번호 (8자 이상)");
    expect(
      screen.getByText("비밀번호 (8자 이상)", { includeHiddenElements: true }),
    ).not.toBeVisible();

    await fireEvent.changeText(field, "a");
    expect(
      screen.queryByText("비밀번호 (8자 이상)", {
        includeHiddenElements: true,
      }),
    ).toBeNull();
  });
});

describe("F3-04 2번 이메일 신청", () => {
  it("성공하면 승인 대기 화면 (앞뒤 공백을 뗀 이메일·이름, 지금 동의 버전)", async () => {
    startServer();
    server.me = {
      ...server.me,
      name: "홍길동",
      email: "hong@example.com",
      status: "pending",
      role: "user",
    };
    await openEmailApply();
    await fillValid();
    await apply();

    expect(await screen.findByTestId("pending-screen")).toBeOnTheScreen();
    expect(fakeAuth.signUpBodies[0]).toEqual({
      email: "hong@example.com",
      password: "password1",
      name: "홍길동",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
  });

  it("같은 이메일이 있으면 이메일 칸 아래 문구, 입력은 남는다", async () => {
    startServer();
    fakeAuth.signUpError = {
      status: 422,
      code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
    };
    await openEmailApply();
    await fillValid();
    await apply();

    expect(
      await screen.findByText(
        "이미 이 이메일로 신청한 계정이 있습니다. 처음에 쓴 방법(이메일, Apple, Google)으로 로그인해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("apply-password").props.value).toBe("password1");
  });

  it("서버가 옛 동의 버전이라고 하면 동의 칸 아래 업데이트 안내, 동의 체크가 풀린다", async () => {
    startServer();
    fakeAuth.signUpError = {
      status: 400,
      code: "APPLICATION_INVALID",
      errors: [{ field: "terms", code: "outdated_version" }],
    };
    await openEmailApply();
    await fillValid();
    await apply();

    expect(
      await screen.findByText(
        "처리방침이 바뀌어 이 버전의 앱으로는 신청할 수 없습니다. 앱을 업데이트한 뒤 다시 신청해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("checkbox", {
        name: "처리방침을 읽었고 가입에 동의합니다",
      }).props.accessibilityState,
    ).toMatchObject({ checked: false });
  });
});

describe("F3-04 신청서 전 계정 (Apple·Google로 들어옴)", () => {
  it("Apple 중계 주소는 이메일 숨김, 이름은 미리 채우고, 내면 승인 대기", async () => {
    startServer();
    knownStatus.value = null;
    server.me = {
      ...server.me,
      name: "길동",
      email: "abc@privaterelay.appleid.com",
      providers: ["apple"],
      status: "incomplete",
      role: "user",
    };
    await renderRouter(APP_DIR);

    const form = within(await screen.findByTestId("application-screen"));
    expect(form.getByLabelText("Apple 계정, 이메일 숨김")).toBeOnTheScreen();
    expect(form.getByTestId("apply-name").props.value).toBe("길동");
    expect(
      form.getByRole("button", { name: "다른 방법으로 로그인" }),
    ).toBeOnTheScreen();

    await fireEvent.press(
      form.getByRole("checkbox", { name: "만 14세 이상입니다" }),
    );
    await fireEvent.press(
      form.getByRole("checkbox", {
        name: "처리방침을 읽었고 가입에 동의합니다",
      }),
    );
    await apply();
    expect(await screen.findByTestId("pending-screen")).toBeOnTheScreen();
    expect(server.applicationBodies[0]).toEqual({
      name: "길동",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
  });
});

describe("F3-04 3·5번 승인 대기 화면", () => {
  function pending() {
    startServer();
    knownStatus.value = "pending";
    server.me = {
      ...server.me,
      name: "홍길동",
      email: "hong@example.com",
      status: "pending",
      role: "user",
    };
  }

  it("신청 내용과 로그인 방법, 다시 확인하면 아직 승인 전, 승인되면 온보딩 (F3-04 3번)", async () => {
    pending();
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");
    expect(screen.getByText("승인을 기다리고 있습니다")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("로그인 방법, 이메일 · hong@example.com"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "다시 확인" }));
    expect(await screen.findByText("아직 승인 전입니다.")).toBeOnTheScreen();

    server.me = { ...server.me, status: "approved" };
    await fireEvent.press(screen.getByRole("button", { name: "다시 확인" }));
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
  });

  it("신청 취소 → 확인 → 비밀번호 → 지움 → 로그인 첫 화면 + 완료 문구", async () => {
    pending();
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");

    await fireEvent.press(screen.getByRole("button", { name: "신청 취소" }));
    expect(alertSpy.mock.calls.at(-1)?.[0]).toBe("신청을 취소할까요?");
    await pressAlertButton("신청 취소");
    expect(promptSpy.mock.calls.at(-1)?.[0]).toBe("비밀번호 확인");
    await pressAlertButton("지우기", "my-password");

    expect(await screen.findByTestId("login-screen")).toBeOnTheScreen();
    expect(
      screen.getByText("신청을 취소하고 계정을 지웠습니다."),
    ).toBeOnTheScreen();
  });

  it("오프라인이면 지워진 것처럼 보이지 않고 실패 문구", async () => {
    pending();
    fakeAuth.deleteUserError = { status: 0 };
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");

    await fireEvent.press(screen.getByRole("button", { name: "신청 취소" }));
    await pressAlertButton("신청 취소");
    await pressAlertButton("지우기", "my-password");

    expect(
      await screen.findByText(
        "서버에 연결하지 못해 지우지 않았습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("pending-screen")).toBeOnTheScreen();
  });

  it("비밀번호 칸이 비었으면 보내지 않는다", async () => {
    pending();
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");
    await fireEvent.press(screen.getByRole("button", { name: "신청 취소" }));
    await pressAlertButton("신청 취소");
    await pressAlertButton("지우기", "");

    expect(screen.getByTestId("pending-screen")).toBeOnTheScreen();
  });
});

describe("F3-09 온보딩 (34.3)", () => {
  /**
   * bodyConsentVersion: `/api/me`의 몸 정보 동의 버전 (F3-28, 없으면 B3-47 전처럼 null)
   * storageStatus: ① 상태 (decisions 362행 확인용)
   */
  async function approvedFromPending(
    bodyConsentVersion: string | null = null,
    storageStatus: "none" | "outdated" = "none",
  ) {
    startServer();
    knownStatus.value = "pending";
    server.me = {
      ...server.me,
      name: "홍길동",
      status: "pending",
      role: "user",
      bodyConsent: {
        storage: { status: storageStatus, version: bodyConsentVersion },
        ai: { status: "none", version: bodyConsentVersion },
      },
    };
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");
    server.me = { ...server.me, status: "approved" };
    await fireEvent.press(screen.getByRole("button", { name: "다시 확인" }));
    return screen.findByTestId("onboarding-screen");
  }

  it("1번 대기 → 승인이면 온보딩, 건너뛰면 식단이고 저장하지 않는다", async () => {
    await approvedFromPending();
    expect(screen.getByText("승인됐습니다")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "건너뛰기" }));
    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(server.calls.filter((c) => c.startsWith("PUT "))).toEqual([]);
  });

  it("2번 범위 밖 칼로리는 칸 아래 문구와 '입력을 확인해 주세요.', 넘어가지 않는다", async () => {
    await approvedFromPending();
    await fireEvent.changeText(
      await screen.findByTestId("settings-kcal"),
      "100",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 시작" }),
    );
    expect(await screen.findByText("입력을 확인해 주세요.")).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-screen")).toBeOnTheScreen();
  });

  it("저장하고 시작: 바뀐 칸만 저장하고 식단으로", async () => {
    await approvedFromPending();
    await fireEvent.changeText(
      await screen.findByTestId("settings-kcal"),
      "2000",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "저장하고 시작" }),
    );
    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
    expect(server.calls.filter((c) => c.startsWith("PUT "))).toEqual([
      "PUT /api/settings",
    ]);
  });

  it("5번 관리자(심바)는 대기 → 승인이어도 온보딩이 없다", async () => {
    startServer();
    knownStatus.value = "pending";
    server.me = { ...server.me, status: "pending" };
    await renderRouter(APP_DIR);
    await screen.findByTestId("pending-screen");
    server.me = { ...server.me, status: "approved" };
    await fireEvent.press(screen.getByRole("button", { name: "다시 확인" }));
    expect(await screen.findByTestId("plan-screen")).toBeOnTheScreen();
  });

  it("F3-28 6번: 몸 정보 동의 버전이 null이면 몸 정보 입구가 없고 꼬리말도 그대로", async () => {
    await approvedFromPending();
    expect(screen.queryByTestId("body-entrance")).toBeNull();
    expect(
      screen.queryByText(/키·몸무게·목표를 넣으면 계산해 추천합니다/),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "건너뛰기" })).toBeOnTheScreen();
  });

  it("F3-28 1번: 버전이 있으면 셋째 칸 '몸 정보로 추천받기'와 꼬리말 문장. ① 없음이면 ① 시트, 동의하지 않으면 온보딩 그대로", async () => {
    await approvedFromPending("e2e-test");
    expect(
      await screen.findByText(
        "하루 합계가 칼로리 기준의 90~110%, 단백질 기준의 90% 이상이면 기준 충족입니다. 키·몸무게·목표를 넣으면 계산해 추천합니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "몸 정보로 추천받기" }),
    );
    expect(
      await screen.findByTestId("body-storage-consent-sheet"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "동의하지 않음" }),
    );
    expect(await screen.findByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(screen.queryByTestId("body-storage-consent-sheet")).toBeNull();
    expect(screen.getByRole("button", { name: "건너뛰기" })).toBeOnTheScreen();
  });

  it("362행: 온보딩 입구는 ① 다시 동의 전(outdated)이어도 ① 시트부터", async () => {
    await approvedFromPending("e2e-test", "outdated");
    await fireEvent.press(
      await screen.findByRole("button", { name: "몸 정보로 추천받기" }),
    );
    expect(
      await screen.findByTestId("body-storage-consent-sheet"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("바뀐 내용에 다시 동의해 주세요"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("body-input-screen")).toBeNull();
  });
});
