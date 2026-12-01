import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { renderAppWithBar } from "../assistant/testing/render-app-with-bar";
import { resetSecureStore } from "../assistant/testing/secure-store-mock";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import {
  remainingSeconds,
  remainingText,
  remainingVoice,
} from "./pairing-countdown";

// F3-10 앱 쪽 (design-v3 35.1·35.2). 연결 코드 주소(B3-18)는 v3/after-b에만 있어 가짜 서버로 본다.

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
    secureStore: true,
    clipboard: true,
  },
}));
jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(async () => true),
}));
jest.mock("expo-secure-store", () =>
  jest.requireActual("../assistant/testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

let server: FakeServer;

beforeEach(() => {
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  installFakeServer(server);
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.impactAsync).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

async function openSettings() {
  await renderAppWithBar("/settings");
  await act(async () => {});
  await screen.findByTestId("settings-account-row");
}

async function openPairing() {
  await openSettings();
  await fireEvent.press(await screen.findByTestId("settings-extension-row"));
  await screen.findByTestId("extension-pairing-screen");
}

const box = () => screen.getByTestId("pairing-code-box");
const button = (name: string) => screen.getByRole("button", { name });

describe("35.1 설정의 자리", () => {
  it("승인됐고 자동 담기가 켜진 계정에만 쿠팡 PC 확장 묶음이 있다", async () => {
    await openSettings();
    expect(await screen.findByText("쿠팡 PC 확장")).toBeOnTheScreen();
    expect(screen.getByTestId("settings-extension-row")).toBeOnTheScreen();
  });

  it("자동 담기가 꺼진 계정에는 머리말까지 없다 (F3-10 4번)", async () => {
    server.me = { ...server.me, autoCartEnabled: false };
    await openSettings();
    expect(screen.queryByText("쿠팡 PC 확장")).toBeNull();
    expect(screen.queryByTestId("settings-extension-row")).toBeNull();
  });
});

describe("35.2 확장 연결 화면", () => {
  it("열리면 누를 것 없이 코드를 받아 네 자리마다 띄워 보이고, 남은 시간은 expiresAt에서 센다", async () => {
    await openPairing();
    expect(await screen.findByText("4821 0937")).toBeOnTheScreen();
    expect(server.calls).toContain("POST /api/extension/pairing-code");
    expect(box()).toHaveAccessibleName(
      /^연결 코드, 4 8 2 1 0 9 3 7, \d+분 \d+초 남음$/,
    );
    expect(screen.getByText(/^(10:00|9:5\d) 남음$/)).toBeOnTheScreen();
  });

  it("복사: 띄어쓰기 없는 8자리를 넣고 글자가 복사했습니다로 바뀐다 (진동 success)", async () => {
    await openPairing();
    await screen.findByText("4821 0937");
    await fireEvent.press(button("복사"));
    expect(
      jest.requireMock<{ setStringAsync: jest.Mock }>("expo-clipboard")
        .setStringAsync,
    ).toHaveBeenCalledWith("48210937");
    expect(await screen.findByText("복사했습니다")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("새 코드 받기: 앞 코드를 지우고 새 코드 (진동 light), 복사했습니다는 복사로 돌아간다", async () => {
    await openPairing();
    await screen.findByText("4821 0937");
    await fireEvent.press(button("복사"));
    await screen.findByText("복사했습니다");
    await fireEvent.press(button("새 코드 받기"));
    expect(await screen.findByText("4821 0938")).toBeOnTheScreen();
    expect(screen.queryByText("4821 0937")).toBeNull();
    expect(button("복사")).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalled();
  });

  it("떠났다 돌아오면 새로 받는다 (코드는 기기에 저장하지 않는다)", async () => {
    await openPairing();
    await screen.findByText("4821 0937");
    await act(async () => router.back());
    await fireEvent.press(await screen.findByTestId("settings-extension-row"));
    expect(await screen.findByText("4821 0938")).toBeOnTheScreen();
  });

  it("끝남: 코드는 사라지고 코드가 끝났습니다, 복사는 누를 수 없고 새 코드 받기가 주 버튼", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-12-06T03:00:00.000Z") });
    await openPairing();
    await screen.findByText("4821 0937");
    await act(async () => {
      jest.setSystemTime(Date.parse("2026-12-06T03:09:01.000Z"));
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText("곧 끝남 · 0:59 남음")).toBeOnTheScreen();
    await act(async () => {
      jest.setSystemTime(Date.parse("2026-12-06T03:10:00.000Z"));
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText("코드가 끝났습니다")).toBeOnTheScreen();
    expect(screen.getByText("새 코드를 받아 주세요.")).toBeOnTheScreen();
    expect(screen.queryByText("4821 0937")).toBeNull();
    expect(button("복사")).toBeDisabled();
    expect(button("새 코드 받기")).toBeEnabled();
  });

  it("403 auto_cart_disabled: 상자 자리 전체가 안내로 바뀌고 단추 둘이 없다. 설정으로 돌아가면 묶음이 없다", async () => {
    server.pairingReply = "auto_cart_disabled";
    await openPairing();
    expect(
      await screen.findByText(
        "쿠팡 자동 담기가 꺼져 있어 확장을 연결할 수 없습니다. 자동 담기는 심바가 켭니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "복사" })).toBeNull();
    expect(screen.queryByRole("button", { name: "새 코드 받기" })).toBeNull();
    await waitFor(() =>
      expect(
        server.calls.filter((call) => call === "GET /api/me").length,
      ).toBeGreaterThan(1),
    );
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByText("쿠팡 PC 확장")).toBeNull());
  });

  it.each([
    [
      "network",
      "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
    ],
    ["fail", "연결 코드를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요."],
  ] as const)(
    "처음 받기 실패(%s): 상자에 코드를 받지 못했습니다, 아래 알림 줄과 다시 시도",
    async (reply, text) => {
      server.pairingReply = reply;
      await openPairing();
      expect(await screen.findByText(text)).toBeOnTheScreen();
      expect(screen.getByText("코드를 받지 못했습니다")).toBeOnTheScreen();
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Error,
      );
      server.pairingReply = "issue";
      await fireEvent.press(button("다시 시도"));
      expect(await screen.findByText("4821 0937")).toBeOnTheScreen();
      expect(screen.queryByText(text)).toBeNull();
    },
  );

  it("새 코드 받기가 실패하면 앞 코드를 지운 상자는 코드를 받지 못했습니다", async () => {
    await openPairing();
    await screen.findByText("4821 0937");
    server.pairingReply = "fail";
    await fireEvent.press(button("새 코드 받기"));
    expect(
      await screen.findByText(
        "연결 코드를 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("코드를 받지 못했습니다")).toBeOnTheScreen();
  });
});

describe("남은 시간 글", () => {
  it.each([
    [581, "9:41 남음", "9분 41초 남음"],
    [60, "곧 끝남 · 1:00 남음", "곧 끝남, 1분 0초 남음"],
    [59, "곧 끝남 · 0:59 남음", "곧 끝남, 59초 남음"],
  ])("%i초 → %s", (seconds, text, voice) => {
    expect(remainingText(seconds)).toBe(text);
    expect(remainingVoice(seconds)).toBe(voice);
  });

  it("남은 초는 올리고 0 아래로 내려가지 않는다", () => {
    const expiresAt = "2026-12-06T03:10:00.000Z";
    expect(remainingSeconds(expiresAt, Date.parse(expiresAt) - 400)).toBe(1);
    expect(remainingSeconds(expiresAt, Date.parse(expiresAt) + 5000)).toBe(0);
  });
});
