import { act, renderHook } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { getNetworkStateAsync } from "expo-network";
import type { ReactNode } from "react";
import { usePlanNotices } from "../plan/plan-notices-context";
import { PlanNoticesProvider } from "../plan/plan-notices-provider";
import { kakaoAppKey } from "./kakao-app-key";
import type { ShareCard } from "./now-meal-share";
import { useShareAction } from "./use-share-action";

// tickets-v3 F3-75 2·7번, design-v3 62.7. 앱 키·메뉴 이름은 지어낸 값이다
jest.mock("expo-network", () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("./kakao-app-key", () => ({ kakaoAppKey: jest.fn() }));
const mockAvailability = { kakaoShare: true };
// 가져오기가 먼저 돌아 이 값보다 공장이 먼저 불리므로, 읽을 때 꺼내도록 게터로 둔다
jest.mock("../ui/native-availability", () => ({
  get nativeAvailability() {
    return mockAvailability;
  },
}));

const { initializeKakaoSDK } = jest.requireMock<{
  initializeKakaoSDK: jest.Mock;
}>("@react-native-kakao/core");
const { shareFeedTemplate } = jest.requireMock<{
  shareFeedTemplate: jest.Mock;
}>("@react-native-kakao/share");
const network = getNetworkStateAsync as jest.Mock;
const appKey = kakaoAppKey as jest.Mock;

const WEEK = "2026-12-21";
const CARD: ShareCard = {
  title: "오늘 저녁",
  description: "버섯 전골 시험메뉴",
  imageUrl: "https://jipbap.vercel.app/share/kakao-feed-default-v2.png",
};

function wrapper({ children }: { children: ReactNode }) {
  return <PlanNoticesProvider>{children}</PlanNoticesProvider>;
}

function renderAction() {
  return renderHook(
    () => ({ share: useShareAction(WEEK), notices: usePlanNotices() }),
    { wrapper },
  );
}

/** 공유 한 번이 끝날 때까지 (동적 import·SDK 약속이 풀리게) */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  appKey.mockReturnValue("test-app-key");
  mockAvailability.kakaoShare = true;
  network.mockResolvedValue({ isConnected: true, isInternetReachable: true });
});

describe("F3-75 7번 누른 뒤 흐름 (62.7)", () => {
  it("공유를 부르고, 결과를 모르므로 알림 줄·진동이 없다", async () => {
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(initializeKakaoSDK).toHaveBeenCalledWith("test-app-key");
    expect(shareFeedTemplate).toHaveBeenCalledTimes(1);
    expect(result.current.notices.weekNotice).toBeNull();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("F3-75 2번: SDK에 넘기는 값은 템플릿 하나뿐이고 62.3 표의 값만 있다", async () => {
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(shareFeedTemplate.mock.calls[0]).toStrictEqual([
      {
        template: {
          content: {
            title: "오늘 저녁",
            description: "버섯 전골 시험메뉴",
            imageUrl:
              "https://jipbap.vercel.app/share/kakao-feed-default-v2.png",
            imageWidth: 800,
            imageHeight: 400,
            link: {
              webUrl: "https://jipbap.vercel.app/",
              mobileWebUrl: "https://jipbap.vercel.app/",
            },
          },
          buttonTitle: "집밥 앱 소개",
        },
      },
    ]);
  });

  it("인터넷이 없다고 알려 주면 SDK를 부르지 않고 알림 줄 '인터넷 없음', 진동 error", async () => {
    network.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(shareFeedTemplate).not.toHaveBeenCalled();
    expect(result.current.notices.weekNotice).toEqual({
      weekStart: WEEK,
      kind: "failure",
      text: "인터넷에 연결되어 있지 않아 카카오톡 공유를 열지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.",
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("연결 상태를 모르면(읽기 실패) 막지 않고 공유를 부른다", async () => {
    network.mockRejectedValue(new Error("network module"));
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(shareFeedTemplate).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "공유 실패",
      () => shareFeedTemplate.mockRejectedValueOnce(new Error("4011")),
    ],
    [
      "앱 키 초기화 실패",
      () => initializeKakaoSDK.mockRejectedValueOnce(new Error("init")),
    ],
  ])(
    "SDK가 실패를 돌려주면(%s) 알림 줄 '열지 못함', 진동 error, 앱이 멈추지 않는다",
    async (_, arrange) => {
      arrange();
      const { result } = await renderAction();
      await act(async () => result.current.share(CARD));
      await settle();
      expect(result.current.notices.weekNotice).toEqual({
        weekStart: WEEK,
        kind: "failure",
        text: "카카오톡 공유를 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      });
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Error,
      );
      // 다시 누르면 다시 시도한다 (알림 줄을 지우고)
      await act(async () => result.current.share(CARD));
      await settle();
      expect(result.current.notices.weekNotice).toBeNull();
    },
  );

  it("카카오 네이티브가 없는 빌드(기존 빌드)면 모듈을 불러오지 않고 알림 줄 '열지 못함', 진동 error", async () => {
    mockAvailability.kakaoShare = false;
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(initializeKakaoSDK).not.toHaveBeenCalled();
    expect(shareFeedTemplate).not.toHaveBeenCalled();
    expect(result.current.notices.weekNotice).toEqual({
      weekStart: WEEK,
      kind: "failure",
      text: "카카오톡 공유를 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("부르는 동안 다시 누르면 무시한다 (두 번 열리지 않게)", async () => {
    let finish: () => void = () => {};
    shareFeedTemplate.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(shareFeedTemplate).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await act(async () => result.current.share(CARD));
    await settle();
    expect(shareFeedTemplate).toHaveBeenCalledTimes(2);
  });

  it("누르면 이전 알림 줄을 지운다 (다음 동작, v2 1.11)", async () => {
    const { result } = await renderAction();
    await act(async () =>
      result.current.notices.setWeekNotice(WEEK, {
        kind: "done",
        text: "확정했습니다.",
      }),
    );
    await act(async () => result.current.share(CARD));
    await settle();
    expect(result.current.notices.weekNotice).toBeNull();
  });

  it("앱 키가 없는 빌드에서는 아무것도 부르지 않는다 (항목도 보이지 않는다)", async () => {
    appKey.mockReturnValue(null);
    const { result } = await renderAction();
    await act(async () => result.current.share(CARD));
    await settle();
    expect(network).not.toHaveBeenCalled();
    expect(shareFeedTemplate).not.toHaveBeenCalled();
  });
});
