/**
 * 알림의 앱 쪽 바탕 (F2-17 1·3·4번 중 앱 안에서 확인할 수 있는 부분, docs/design-v2.md 11.3~11.5).
 * 실제 알림이 오는지는 실기기에서 본다. expo-notifications 대역은 testing/native-module-mocks.ts.
 */
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { AppState, type AppStateStatus } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { forgetAppliedNotifications } from "./apply-scheduled-notifications";
import { notificationPermission } from "./notification-permission";
import { sendTestNotification } from "./send-test-notification";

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
  }
  return { File, Paths: { document: "doc" }, __files: files };
});
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: true,
    widgets: false,
  },
}));

type MockNotifications = {
  __state: {
    permission: "undetermined" | "granted" | "denied";
    answer: "granted" | "denied";
    lastResponse: unknown;
    scheduled: { content: { data: unknown }; trigger: unknown }[];
  };
  __tap: (response: unknown) => void;
  requestPermissionsAsync: jest.Mock;
};
const mockNotifications =
  jest.requireMock<MockNotifications>("expo-notifications");
const notifications = mockNotifications.__state;

const appStateListeners = new Set<(state: AppStateStatus) => void>();
jest
  .spyOn(AppState, "addEventListener")
  .mockImplementation((_type, handler) => {
    appStateListeners.add(handler);
    return { remove: () => appStateListeners.delete(handler) };
  });

async function reappear() {
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("background");
  });
  await act(async () => {
    for (const listener of [...appStateListeners]) listener("active");
  });
}

const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");

/** 맡겨 둔 알림 중 일요일 알림(F2-22)만 (평가 요청 F2-19는 따로 본다) */
function weekNotifications() {
  return (
    notifications.scheduled as { content: { threadIdentifier?: string } }[]
  ).filter((item) => item.content.threadIdentifier === "week");
}

const APP_DIR = "./src/app";
let server: FakeServer;

async function openApp(today = "2026-12-02") {
  server = createFakeServer(today);
  server.weeks["2026-11-30"] = { status: "confirmed" };
  installFakeServer(server);
  await renderRouter(APP_DIR);
  await screen.findByText(/ · (초안|확정됨|식단 없음)/);
}

function tapResponse(data: unknown, identifier = "n-1") {
  return {
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: { request: { identifier, content: { data } } },
  };
}

beforeEach(() => {
  forgetAppliedNotifications();
  storedFiles.clear();
  appStateListeners.clear();
  jest.clearAllMocks();
  notifications.permission = "undetermined";
  notifications.answer = "granted";
  notifications.lastResponse = null;
  notifications.scheduled = [];
});

describe("F2-17 1번 앱을 처음 열 때 권한을 묻지 않는다 (11.4)", () => {
  it("앱을 열기만 해서는 iOS 권한 창이 뜨지 않는다", async () => {
    await openApp();
    await waitFor(() => expect(notificationPermission()).toBe("undetermined"));
    expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe("F2-17 4번·F2-22 6번 권한 상태가 바뀌면 다시 나타날 때 예약한다", () => {
  it("처음에 거절했다가 아이폰 설정에서 켜고 돌아오면, 앱 안에서 아무것도 하지 않아도 일요일 알림이 예약된다", async () => {
    notifications.permission = "denied";
    await openApp();
    await waitFor(() => expect(notificationPermission()).toBe("denied"));
    expect(weekNotifications()).toEqual([]);

    notifications.permission = "granted";
    await reappear();

    await waitFor(() => expect(weekNotifications()).toHaveLength(1));
    expect(notificationPermission()).toBe("granted");
  });

  it("켜 둔 알림을 아이폰 설정에서 끄면 오류 없이 꺼짐으로 바뀌고 예약하지 않는다", async () => {
    notifications.permission = "granted";
    await openApp();
    await waitFor(() => expect(weekNotifications()).toHaveLength(1));
    const scheduleCalls = jest.mocked(
      jest.requireMock<{ scheduleNotificationAsync: jest.Mock }>(
        "expo-notifications",
      ).scheduleNotificationAsync,
    ).mock.calls.length;

    notifications.permission = "denied";
    await reappear();

    await waitFor(() => expect(notificationPermission()).toBe("denied"));
    expect(
      jest.requireMock<{ scheduleNotificationAsync: jest.Mock }>(
        "expo-notifications",
      ).scheduleNotificationAsync.mock.calls,
    ).toHaveLength(scheduleCalls);
    // F2-17 2번: 앱의 다른 기능은 그대로
    expect(screen.getByText("이번 주 · 확정됨")).toBeOnTheScreen();
  });
});

describe("F2-17 3번 시험 알림과 알림을 눌렀을 때 (11.3)", () => {
  it("시험 알림은 5초 뒤로 예약되고, 누르면 식단 탭의 오늘이 열린다", async () => {
    notifications.permission = "granted";
    await openApp();
    // 보던 주를 다음 주로 옮겨 둔다 (알림을 누르면 이번 주로 돌아오는지 보려고)
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 식단 없음");

    await act(async () => {
      await sendTestNotification();
    });
    // 일요일 알림(F2-22)과 함께 맡겨진다
    expect(notifications.scheduled).toContainEqual({
      content: {
        title: "시험 알림",
        body: "누르면 식단 탭의 오늘이 열립니다.",
        data: { planDay: { kind: "today" } },
      },
      trigger: { type: "timeInterval", seconds: 5 },
    });

    await act(async () => {
      mockNotifications.__tap(tapResponse({ planDay: { kind: "today" } }));
    });

    await screen.findByText("이번 주 · 확정됨");
    expect(
      screen.getByRole("button", { name: /^수 2[ ,].*오늘/ }).props
        .accessibilityState,
    ).toMatchObject({ selected: true });
  });

  it("권한을 아직 묻지 않았으면 시험 알림이 먼저 권한을 묻는다", async () => {
    await openApp();
    await act(async () => {
      await sendTestNotification();
    });
    expect(mockNotifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(weekNotifications()).toHaveLength(1);
  });

  it("다른 탭에 있을 때 평가 요청처럼 그 날을 가리키는 알림을 누르면 식단 탭의 그 주·요일", async () => {
    notifications.permission = "granted";
    await openApp();
    server.weeks["2026-12-07"] = { status: "draft" };
    await act(async () => router.navigate("/recipes"));

    await act(async () => {
      mockNotifications.__tap(
        tapResponse({
          planDay: { kind: "day", weekStart: "2026-12-07", day: "2026-12-09" },
        }),
      );
    });

    await screen.findByText("다음 주 · 초안");
    expect(
      screen.getByRole("button", { name: /^수 9[ ,]/ }).props
        .accessibilityState,
    ).toMatchObject({ selected: true });
  });

  it("알림으로 앱이 처음 열렸으면 기억한 주가 아니라 알림이 가리키는 주가 보인다", async () => {
    notifications.permission = "granted";
    notifications.lastResponse = tapResponse({
      planDay: { kind: "day", weekStart: "2026-12-07", day: "2026-12-07" },
    });
    server = createFakeServer("2026-12-02");
    server.weeks["2026-11-30"] = { status: "confirmed" };
    server.weeks["2026-12-07"] = { status: "draft" };
    installFakeServer(server);
    await renderRouter(APP_DIR);

    await screen.findByText("다음 주 · 초안");
  });

  it("모르는 모양의 알림을 누르면 앱만 열리고 보던 주는 그대로", async () => {
    await openApp();
    await act(async () => {
      mockNotifications.__tap(tapResponse({ something: 1 }, "n-2"));
    });
    expect(screen.getByText("이번 주 · 확정됨")).toBeOnTheScreen();
  });
});
