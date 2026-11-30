/**
 * 주 안내: 싫어하는 재료를 빼지 못한 일요일 초안 (F2-22 7번, docs/design-v2.md 2.3 "주 안내" 1번, D2-08 4번).
 * 확정·새로 짜기 단추는 내비게이션 막대(시스템이 그림)에 있어, 다른 식단 테스트처럼 같은 동작의 보통 버튼으로 바꿔 누른다.
 */
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { requestPlanDay } from "../navigation/plan-day-request";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import type { PlanHeaderToolbar } from "./plan-header-toolbar";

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
    notifications: false,
    widgets: false,
  },
}));

jest.mock("./plan-header-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PlanHeaderToolbar: ({
      view,
      busy,
      onConfirm,
      onRegenerate,
    }: Parameters<typeof PlanHeaderToolbar>[0]) =>
      view?.plan?.status === "draft" ? (
        <>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onRegenerate}
          >
            <Text>막대 새로 짜기</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onConfirm}
          >
            <Text>막대 확정</Text>
          </Pressable>
        </>
      ) : null,
  };
});

const TOO_FEW =
  "일요일 자동 초안이 싫어하는 재료가 든 레시피를 빼면 레시피가 모자라서, 빼지 않고 만들었습니다. 훑어보고 바꿀 끼니는 교체해 주세요.";
const JUDGE_FAILED =
  "일요일 자동 초안이 싫어하는 재료를 확인하지 못해, 빼지 않고 만들었습니다. 훑어보고 바꿀 끼니는 교체해 주세요.";

const APP_DIR = "./src/app";
let server: FakeServer;

/** 오늘 2026-12-06(일), 다음 주(12.7)가 일요일 자동 초안 */
async function openApp(nextWeek: FakeServer["weeks"][string]): Promise<void> {
  server = createFakeServer("2026-12-06");
  server.weeks["2026-11-30"] = { status: "confirmed" };
  server.weeks["2026-12-07"] = nextWeek;
  installFakeServer(server);
  await renderRouter(APP_DIR);
  await screen.findByText("이번 주 · 확정됨");
}

async function goToNextWeek(statusText: string) {
  await fireEvent.press(screen.getByRole("button", { name: "다음 주" }));
  await screen.findByText(statusText);
}

beforeEach(() => {
  storedFiles.clear();
  jest.clearAllMocks();
});

describe("F2-22 7번 싫어하는 재료를 빼지 못한 초안의 주 안내 (2.3)", () => {
  it("레시피가 모자라서 빼지 못함: 그 주에 안내가 보이고, 요일을 바꿔도 남고, 확정하면 사라진다", async () => {
    await openApp({ status: "draft", dislikedNotExcluded: "too_few_recipes" });
    // 이번 주(확정)에는 없다
    expect(screen.queryByText(TOO_FEW)).toBeNull();

    await goToNextWeek("다음 주 · 초안");
    expect(screen.getByText(TOO_FEW)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: /^수 9[ ,]/ }));
    expect(screen.getByText(TOO_FEW)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "막대 확정" }));
    await screen.findByText("다음 주 · 확정됨");
    // 주 안내는 사라지고 확정 결과 알림만 남는다
    expect(screen.queryByText(TOO_FEW)).toBeNull();
    expect(
      screen.getByText("확정했습니다. 장보기 목록이 만들어졌습니다."),
    ).toBeOnTheScreen();
  });

  it("판정 실패: 그 문구가 보이고, 손으로 새로 짜면(서버가 값을 지움) 사라진다. 새로 짜기 결과 알림은 그 아래에 함께 올 수 있다", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await openApp({ status: "draft", dislikedNotExcluded: "judge_failed" });
    await goToNextWeek("다음 주 · 초안");
    expect(screen.getByText(JUDGE_FAILED)).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "막대 새로 짜기" }),
    );
    const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[];
    await act(async () => {
      buttons.find((button) => button.text === "새로 짜기")?.onPress?.();
    });

    await screen.findByText("다음 주 · 초안");
    await act(async () => {});
    expect(screen.queryByText(JUDGE_FAILED)).toBeNull();
  });

  it("확정된 주에는 값이 남아 있어도 보이지 않는다", async () => {
    await openApp({
      status: "confirmed",
      dislikedNotExcluded: "too_few_recipes",
    });
    await goToNextWeek("다음 주 · 확정됨");
    expect(screen.queryByText(TOO_FEW)).toBeNull();
  });

  it("일요일 알림을 눌러 그 주로 들어오면 안내가 보인다 (11.1, 알림 문구는 그대로)", async () => {
    await openApp({ status: "draft", dislikedNotExcluded: "judge_failed" });

    await act(async () => {
      requestPlanDay({
        kind: "day",
        weekStart: "2026-12-07",
        day: "2026-12-07",
      });
    });

    await screen.findByText("다음 주 · 초안");
    expect(screen.getByText(JUDGE_FAILED)).toBeOnTheScreen();
  });
});
