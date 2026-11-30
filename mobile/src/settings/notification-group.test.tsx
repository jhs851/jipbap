/**
 * 설정의 "알림" 묶음 (F2-17 2번, docs/design-v2.md 11.5). expo-notifications 대역은 testing/native-module-mocks.ts.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, Linking } from "react-native";
import { refreshNotificationPermission } from "../notifications/notification-permission";
import { NotificationGroup } from "./notification-group";

const { __state: notifications } = jest.requireMock<{
  __state: {
    permission: "undetermined" | "granted" | "denied";
    answer: "granted" | "denied";
  };
}>("expo-notifications");

async function renderWith(permission: "undetermined" | "granted" | "denied") {
  notifications.permission = permission;
  await act(async () => {
    await refreshNotificationPermission();
  });
  // 평가 요청 칸(F2-40)이 설정을 읽으므로 캐시 안에서 그린다 (서버 주소가 없어 읽기는 실패하고 그 칸은 뼈대다)
  // gcTime: Infinity — 화면이 내려간 뒤 캐시를 치우는 5분 타이머를 걸지 않는다.
  // 그 타이머가 남으면 `jest --runInBand`가 테스트를 다 마치고도 끝나지 않는다 (qa BUG2-03, async_hooks로 찾음)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={client}>
      <NotificationGroup />
    </QueryClientProvider>,
  );
}

const FOOTER_DENIED =
  "알림이 꺼져 있어 일요일 초안 알림과 평가 요청이 오지 않습니다. 아이폰 설정 > 알림 > 집밥에서 켤 수 있습니다. 식단 확정과 평가는 앱에서 그대로 할 수 있습니다.";

beforeEach(() => {
  jest.clearAllMocks();
  notifications.answer = "granted";
});

describe("F2-17 2번 설정의 알림 묶음", () => {
  it("아직 묻지 않음: 알림 켜기를 누르면 앞 경고창 없이 iOS 권한 창, 허용하면 켜짐", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await renderWith("undetermined");
    expect(screen.getByText("알림")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "알림을 켜면 일요일 오후 4시에 다음 주 식단 초안을, 위 시각에 평가 요청을 알립니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "알림 켜기" }));

    expect(alert).not.toHaveBeenCalled();
    expect(
      jest.requireMock<{ requestPermissionsAsync: jest.Mock }>(
        "expo-notifications",
      ).requestPermissionsAsync,
    ).toHaveBeenCalledWith({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    expect(await screen.findByLabelText("알림, 켜짐")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "알림 켜기" })).toBeNull();
  });

  it("권한 창에서 거절하면 꺼짐과 아이폰 설정 열기, 거절 안내", async () => {
    notifications.answer = "denied";
    await renderWith("undetermined");

    await fireEvent.press(screen.getByRole("button", { name: "알림 켜기" }));

    expect(await screen.findByLabelText("알림, 꺼짐")).toBeOnTheScreen();
    expect(screen.getByText(FOOTER_DENIED)).toBeOnTheScreen();
  });

  it("허용됨: 알림 켜짐(누를 수 없음)과 허용 안내", async () => {
    await renderWith("granted");

    const row = screen.getByLabelText("알림, 켜짐");
    expect(row.props.accessibilityRole).toBeUndefined();
    expect(
      screen.getByText(
        "일요일 오후 4시에 다음 주 식단 초안을, 위 시각에 평가 요청을 알립니다. 알림 전체를 끄려면 아이폰 설정에서 바꿉니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("거절됨: 아이폰 설정 열기는 이 앱의 iOS 설정을 열고, 돌아와 다시 읽으면 바뀐다", async () => {
    const openSettings = jest
      .spyOn(Linking, "openSettings")
      .mockResolvedValue(undefined);
    await renderWith("denied");
    expect(screen.getByLabelText("알림, 꺼짐")).toBeOnTheScreen();
    expect(screen.getByText(FOOTER_DENIED)).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "아이폰 설정 열기" }),
    );
    expect(openSettings).toHaveBeenCalledTimes(1);

    // 아이폰 설정에서 켜고 돌아옴 (다시 나타나면 notification-boot가 다시 읽는다)
    notifications.permission = "granted";
    await act(async () => {
      await refreshNotificationPermission();
    });
    expect(screen.getByLabelText("알림, 켜짐")).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "아이폰 설정 열기" }),
    ).toBeNull();
  });
});
