import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { color } from "../theme/tokens";

// 아이폰의 화면 모드. React Native의 useColorScheme처럼 값이 바뀌면 구독한 화면을 다시 그린다.
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => {
  const { useSyncExternalStore } =
    jest.requireActual<typeof import("react")>("react");
  const listeners = new Set<() => void>();
  let scheme: "light" | "dark" = "light";
  return {
    __esModule: true,
    default: () =>
      useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => scheme,
      ),
    setScheme: (next: "light" | "dark") => {
      scheme = next;
      for (const listener of listeners) listener();
    },
  };
});

const { setScheme } = jest.requireMock<{
  setScheme: (next: "light" | "dark") => void;
}>("react-native/Libraries/Utilities/useColorScheme");

const APP_DIR = "./src/app";

function backgroundOf(testID: string): unknown {
  const style: unknown = screen.getByTestId(testID).props.style;
  return (Array.isArray(style) ? Object.assign({}, ...style) : style)
    ?.backgroundColor;
}

beforeEach(() => {
  setScheme("light");
});

describe("F2-01 1번 앱을 처음 열면 식단 탭이 열린다", () => {
  it("주소 없이 열면 식단 화면이다", async () => {
    const app = await renderRouter(APP_DIR);

    expect(app.getPathname()).toBe("/");
    expect(screen.getByTestId("plan-screen")).toBeOnTheScreen();
  });
});

describe("F2-01 2번 탭 4개 사이를 오간다", () => {
  it.each([
    ["/shopping", "shopping-screen"],
    ["/recipes", "recipes-screen"],
    ["/settings", "settings-screen"],
    ["/", "plan-screen"],
  ] as const)("%s 탭으로 가면 그 화면이 보인다", async (path, testID) => {
    const app = await renderRouter(APP_DIR, { initialUrl: "/settings" });

    await act(async () => router.navigate(path));

    expect(app.getPathname()).toBe(path);
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
  });
});

describe("F2-01 3번 화면 모드를 따른다", () => {
  it("어두운 화면이면 어두운 화면용 바탕색이다", async () => {
    setScheme("dark");

    await renderRouter(APP_DIR);

    expect(backgroundOf("plan-screen")).toBe(color.dark.canvas);
  });

  it("밝은 화면으로 바꾸면 밝은 화면용 바탕색으로 다시 그린다", async () => {
    setScheme("dark");
    await renderRouter(APP_DIR);

    await act(async () => setScheme("light"));

    expect(backgroundOf("plan-screen")).toBe(color.light.canvas);
  });
});
