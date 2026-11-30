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
