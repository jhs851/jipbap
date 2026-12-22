/**
 * 모든 앱 테스트에 거는 네이티브 모듈 대역 (jest.config.js setupFiles).
 * jest-expo는 네이티브 모듈을 빈 대역으로 채워 두어 "있는 것처럼" 보이지만 동작은 하지 않는다.
 * 알림·위젯은 앱의 뿌리(_layout.tsx)에서 늘 돌므로 여기서 동작하는 대역으로 바꾼다.
 * 대역의 상태는 각 테스트가 jest.requireMock으로 꺼내 바꾼다.
 */

type MockListener = (response: unknown) => void;

jest.mock("expo-notifications", () => {
  const responseListeners = new Set<MockListener>();
  const state = {
    permission: "undetermined" as "undetermined" | "granted" | "denied",
    /** 권한 창에서 고를 답 */
    answer: "granted" as "granted" | "denied",
    lastResponse: null as unknown,
    scheduled: [] as unknown[],
  };
  const statusOf = () => ({
    status: state.permission,
    granted: state.permission === "granted",
    canAskAgain: state.permission === "undetermined",
    expires: "never",
    ios: {
      status:
        state.permission === "granted"
          ? 2
          : state.permission === "denied"
            ? 1
            : 0,
    },
  });
  return {
    __state: state,
    __tap: (response: unknown) => {
      for (const listener of responseListeners) listener(response);
    },
    DEFAULT_ACTION_IDENTIFIER: "expo.modules.notifications.actions.DEFAULT",
    IosAuthorizationStatus: {
      NOT_DETERMINED: 0,
      DENIED: 1,
      AUTHORIZED: 2,
      PROVISIONAL: 3,
      EPHEMERAL: 4,
    },
    SchedulableTriggerInputTypes: {
      TIME_INTERVAL: "timeInterval",
      DATE: "date",
    },
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => statusOf()),
    requestPermissionsAsync: jest.fn(async () => {
      if (state.permission === "undetermined") state.permission = state.answer;
      return statusOf();
    }),
    getLastNotificationResponse: jest.fn(() => state.lastResponse),
    clearLastNotificationResponse: jest.fn(() => {
      state.lastResponse = null;
    }),
    addNotificationResponseReceivedListener: jest.fn(
      (listener: MockListener) => {
        responseListeners.add(listener);
        return { remove: () => responseListeners.delete(listener) };
      },
    ),
    scheduleNotificationAsync: jest.fn(async (request: unknown) => {
      state.scheduled.push(request);
      return `id-${state.scheduled.length}`;
    }),
    setNotificationCategoryAsync: jest.fn(async () => null),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => {
      state.scheduled = [];
    }),
  };
});

jest.mock("expo-widgets", () => {
  // layout: 'widget' 표시가 붙은 함수를 빌드 도구가 글자로 바꾼 것 (위젯 확장 안에서 다시 함수로 만들어 돈다)
  const state = { timelines: [] as unknown[][], layout: "" as unknown };
  return {
    __state: state,
    createWidget: (_name: string, layout: unknown) => {
      state.layout = layout;
      return {
        updateTimeline: (entries: unknown[]) => {
          state.timelines.push(entries);
        },
        updateSnapshot: jest.fn(),
        reload: jest.fn(),
      };
    },
  };
});

// 건강 앱(HealthKit) 대역 (design-v3 51장). 기본은 건강 앱이 있는 아이폰, 아직 권한을 묻지 않음, 값 없음.
// 값은 건강 앱에 들어온 순서로 쌓고, 읽은 자리(anchor)는 그 순서의 번호다
type MockHealthSample = { quantity: number; startDate: Date };
type MockHealthQuery = {
  limit: number;
  ascending?: boolean;
  anchor?: string;
  filter?: { date?: { startDate?: Date } };
};

jest.mock("@kingstinct/react-native-healthkit", () => {
  const state = {
    available: true,
    /** 0 unknown, 1 shouldRequest, 2 unnecessary */
    requestStatus: 1,
    /** 권한 시트에서 허용하는가 (거절이면 읽기는 빈 결과, iOS와 같다) */
    allow: true,
    allowed: false,
    sheetShown: 0,
    failRead: false,
    samples: {} as Record<string, MockHealthSample[]>,
    earliest: {} as Record<string, Date>,
  };
  // 일부 기간만 허용이면 허용된 가장 이른 날짜 앞의 값은 보이지 않는다 (iOS 27, design-v3 51.4).
  // 목록 순서가 건강 앱에 들어온 순서라, 앞에 둔 옛 값은 넓힌 뒤에도 읽은 자리(anchor) 앞에 있다 (51.9 미확인 4)
  function visible(type: string): MockHealthSample[] {
    if (!state.allowed) return [];
    const list = state.samples[type] ?? [];
    const from = state.earliest[type];
    return from === undefined
      ? list
      : list.filter((sample) => sample.startDate.getTime() >= from.getTime());
  }
  function after(
    list: MockHealthSample[],
    from: Date | undefined,
  ): MockHealthSample[] {
    return from === undefined
      ? list
      : list.filter((sample) => sample.startDate.getTime() >= from.getTime());
  }
  return {
    __state: state,
    AuthorizationRequestStatus: {
      unknown: 0,
      shouldRequest: 1,
      unnecessary: 2,
    },
    isHealthDataAvailable: () => state.available,
    getRequestStatusForAuthorization: async () => state.requestStatus,
    requestAuthorization: async () => {
      if (state.requestStatus !== 2) {
        state.sheetShown += 1;
        state.requestStatus = 2;
        state.allowed = state.allow;
      }
      return true;
    },
    queryQuantitySamplesWithAnchor: async (
      type: string,
      options: MockHealthQuery,
    ) => {
      if (state.failRead) throw new Error("읽기 실패");
      const all = visible(type);
      const start = options.anchor === undefined ? 0 : Number(options.anchor);
      return {
        samples: after(all.slice(start), options.filter?.date?.startDate),
        deletedSamples: [],
        newAnchor: String(all.length),
      };
    },
    queryQuantitySamples: async (type: string, options: MockHealthQuery) => {
      if (state.failRead) throw new Error("읽기 실패");
      const list = [...after(visible(type), options.filter?.date?.startDate)];
      list.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
      if (options.ascending === false) list.reverse();
      return options.limit > 0 ? list.slice(0, options.limit) : list;
    },
    getEarliestAuthorizedSampleDates: async () => state.earliest,
  };
});

// 카카오 SDK (tickets-v3 F3-75). 실제 모듈은 불러오는 순간 네이티브 모듈을 찾아 jest에서 깨진다.
// 공유는 결과를 돌려주지 않으므로(design-v3 62.7) 대역은 부른 값만 남긴다. 실패는 각 테스트가 mockRejectedValueOnce로 건다
jest.mock("@react-native-kakao/core", () => ({
  initializeKakaoSDK: jest.fn(() => Promise.resolve()),
}));
jest.mock("@react-native-kakao/share", () => ({
  shareFeedTemplate: jest.fn(() => Promise.resolve()),
}));
