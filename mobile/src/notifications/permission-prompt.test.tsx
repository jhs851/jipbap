/**
 * 확정 뒤 알림 권한 앞 경고창 (F2-17 1번, docs/design-v2.md 11.4).
 * 확정 단추는 내비게이션 막대(시스템이 그림)에 있어, 다른 식단 테스트처럼 같은 동작의 보통 버튼으로 바꿔 누른다.
 */

import { QueryClient } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { addDays, weekStartOf } from "../../../domain/date.ts";
import { clearLocalAccountData } from "../auth/clear-local-account-data";
import type { PlanHeaderToolbar } from "../plan/plan-header-toolbar";
import { createFakeServer, installFakeServer } from "../testing/fake-server";
import { forgetAppliedNotifications } from "./apply-scheduled-notifications";
import { readPromptDeclined } from "./permission-prompt-storage";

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
const { __files: storedFiles } = jest.requireMock<{
  __files: Map<string, string>;
}>("expo-file-system");

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  NotificationFeedbackType: { Success: "s", Warning: "w", Error: "e" },
  ImpactFeedbackStyle: { Light: "l" },
}));
jest.mock("../ui/native-availability", () => ({
  nativeAvailability: {
    symbols: false,
    expoUi: false,
    notifications: true,
    widgets: false,
  },
}));

jest.mock("../plan/plan-header-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PlanHeaderToolbar: ({
      view,
      busy,
      onConfirm,
    }: Parameters<typeof PlanHeaderToolbar>[0]) =>
      view?.plan?.status === "draft" ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onConfirm}
        >
          <Text>막대 확정</Text>
        </Pressable>
      ) : null,
  };
});

const { __state: notifications, requestPermissionsAsync } = jest.requireMock<{
  __state: {
    permission: "undetermined" | "granted" | "denied";
    answer: "granted" | "denied";
    scheduled: unknown[];
  };
  requestPermissionsAsync: jest.Mock;
}>("expo-notifications");

/** 맡겨 둔 알림 중 일요일 알림(F2-22)만 (평가 요청 F2-19는 따로 본다) */
function weekNotifications() {
  return (
    notifications.scheduled as { content: { threadIdentifier?: string } }[]
  ).filter((item) => item.content.threadIdentifier === "week");
}

const APP_DIR = "./src/app";

async function confirmDraftWeek() {
  const server = createFakeServer("2026-12-02");
  server.weeks["2026-11-30"] = { status: "draft" };
  server.weeks["2026-12-07"] = { status: "draft" };
  installFakeServer(server);
  await renderRouter(APP_DIR);
  await screen.findByText("이번 주 · 초안");
  await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));
  await screen.findByText("확정했습니다. 장보기 목록이 만들어졌습니다.");
}

let alert: jest.SpyInstance;
function alertButton(text: string): AlertButton {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[] | undefined;
  const button = buttons?.find((candidate) => candidate.text === text);
  if (button === undefined) throw new Error(`${text} 버튼이 없다`);
  return button;
}

beforeEach(() => {
  forgetAppliedNotifications();
  jest.clearAllMocks();
  storedFiles.clear();
  notifications.permission = "undetermined";
  notifications.answer = "granted";
  notifications.scheduled = [];
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
});

describe("F2-17 1번 처음 확정에 성공한 직후 알림 권한을 묻는다 (11.4)", () => {
  it("확정 완료 알림 줄이 나온 뒤 경고창이 뜨고, 알림 받기를 누르면 iOS 권한 창, 허용이면 예약", async () => {
    await confirmDraftWeek();

    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert).toHaveBeenCalledWith(
      "알림을 받을까요?",
      "일요일 오후 4시에 다음 주 식단 초안을, 점심·저녁 뒤에 평가 요청을 알려 드립니다. 평가 요청 시각은 설정에서 바꾸거나 끌 수 있습니다.",
      [
        expect.objectContaining({ text: "나중에", style: "cancel" }),
        expect.objectContaining({ text: "알림 받기" }),
      ],
    );
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    await act(async () => {
      alertButton("알림 받기").onPress?.();
    });

    // 허용되면 바로 일요일 알림이 예약된다 (다음 주가 초안이면 "확정 전")
    await waitFor(() => expect(weekNotifications()).toHaveLength(1));
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.permission).toBe("granted");
  });

  it("나중에를 누르면 기억해 두고 다음 확정 때 다시 묻지 않는다", async () => {
    await confirmDraftWeek();
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await act(async () => {
      alertButton("나중에").onPress?.();
    });
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    // 다음 주도 확정한다
    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 초안");
    await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));
    await screen.findByText("다음 주 · 확정됨");
    await act(async () => {});
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("F3-58: 나중에를 고른 뒤 로그아웃·계정 삭제(clearLocalAccountData)하면 기억이 지워져 다음 확정에 다시 묻는다", async () => {
    await confirmDraftWeek();
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await act(async () => {
      alertButton("나중에").onPress?.();
    });
    expect(readPromptDeclined()).toBe(true);
    screen.unmount();

    await clearLocalAccountData(new QueryClient());
    expect(readPromptDeclined()).toBe(false);

    // 같은 아이폰의 다음 사람(또는 다시 로그인한 X)이 확정
    alert.mockClear();
    await confirmDraftWeek();
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0]?.[0]).toBe("알림을 받을까요?");
  });

  it("이미 허용했거나 거절한 아이폰에서는 묻지 않는다", async () => {
    notifications.permission = "denied";
    await confirmDraftWeek();
    await act(async () => {});
    expect(alert).not.toHaveBeenCalled();
  });
});

describe("F2-22 4번 (Q42 A) 다음 주를 확정하면 일요일 알림이 빠진다", () => {
  it("다음 주가 초안이면 '확정 전'이 예약돼 있다가, 확정하면 예약에서 빠진다", async () => {
    // 일요일 알림은 폰 시계의 "지금"으로 고르므로 폰 시계를 고정하고 서버의 오늘을 그 한국 날짜로 둔다.
    // 수요일 낮으로 둔다 (일요일 16시가 지난 시각이면 다다음 주가 대상이 되어 이 테스트는 맞지 않는다)
    jest.useFakeTimers({ now: Date.parse("2026-12-02T01:00:00.000Z") });
    const today = "2026-12-02";
    const thisWeek = weekStartOf(today);
    const nextWeek = addDays(thisWeek, 7);
    notifications.permission = "granted";
    const server = createFakeServer(today);
    server.weeks[thisWeek] = { status: "confirmed" };
    server.weeks[nextWeek] = { status: "draft" };
    installFakeServer(server);
    await renderRouter(APP_DIR);
    await screen.findByText("이번 주 · 확정됨");

    await waitFor(() =>
      expect(weekNotifications()).toEqual([
        expect.objectContaining({
          identifier: `week-${nextWeek}-draft`,
          content: expect.objectContaining({ title: "다음 주 식단 확정 전" }),
        }),
      ]),
    );

    await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
    await screen.findByText("다음 주 · 초안");
    await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));
    await screen.findByText("다음 주 · 확정됨");

    await waitFor(() => expect(weekNotifications()).toEqual([]));
  });
});
