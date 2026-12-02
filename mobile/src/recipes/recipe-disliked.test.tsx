import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import type { RecipeFormToolbar } from "./recipe-form-toolbar";
import { exampleIngredients, exampleRecipes } from "./testing/recipe-fixtures";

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

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));

jest.mock("./recipe-form-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    RecipeFormToolbar: ({
      saving,
      disabled,
      onSave,
    }: Parameters<typeof RecipeFormToolbar>[0]) => (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || saving, busy: saving }}
        disabled={disabled || saving}
        onPress={onSave}
      >
        <Text>막대 저장</Text>
      </Pressable>
    ),
  };
});

const APP_DIR = "./src/app";
let server: FakeServer;

function startServer() {
  server = createFakeServer("2026-12-02");
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
}

const form = () => within(screen.getByTestId("recipe-form-screen"));

function answerAlert(label: string) {
  return jest
    .spyOn(Alert, "alert")
    .mockImplementation((_title, _message, buttons) => {
      queueMicrotask(() =>
        buttons?.find((button) => button.text === label)?.onPress?.(),
      );
    });
}

async function openEdit(id: number) {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

async function openNew() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
  await act(async () => router.push("/recipes/new"));
  await screen.findByRole("button", { name: "막대 저장" });
}

function startDislikingServer() {
  startServer();
  server.settings = {
    ...server.settings,
    dislikedIngredients: "파프리카, 오이",
  };
  server.dislikedCheck = { status: "found", ingredients: ["안심"] };
}

const save = () =>
  fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-22 싫어하는 재료 경고 (design-v3 43장)", () => {
  it("1번: 걸리면 경고창, 그래도 저장이면 저장된다 (다시 검사하지 않음)", async () => {
    startDislikingServer();
    const alert = answerAlert("그래도 저장");
    await openNew();
    await fireEvent.changeText(form().getByLabelText("이름"), "안심 덮밥");
    await save();
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(alert).toHaveBeenCalledWith(
      "싫어하는 재료가 들어 있습니다",
      "설정의 싫어하는 재료와 맞춰 보니 안심이 걸립니다. AI가 판단한 것이라 틀릴 수 있습니다. 저장해도 식단 짜기는 막지 않습니다.",
      expect.any(Array),
    );
    expect(server.dislikedCheckBodies).toHaveLength(1);
    expect(server.savedRecipeBodies).toHaveLength(1);
  });

  it("1번: 고치기면 폼에 입력 그대로 남고 저장하지 않는다", async () => {
    startDislikingServer();
    answerAlert("고치기");
    await openNew();
    await fireEvent.changeText(form().getByLabelText("이름"), "안심 덮밥");
    await save();
    await act(async () => {});
    expect(server.savedRecipeBodies).toHaveLength(0);
    expect(form().getByLabelText("이름").props.value).toBe("안심 덮밥");
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeEnabled();
  });

  it("2·4번: 걸리지 않음·검사 못 함이면 확인 없이 저장된다", async () => {
    for (const status of ["clean", "failed"] as const) {
      startDislikingServer();
      server.dislikedCheck = { status, ingredients: [] };
      const alert = jest.spyOn(Alert, "alert");
      await openNew();
      await fireEvent.changeText(form().getByLabelText("이름"), "안심 덮밥");
      await save();
      await screen.findByRole("header", { name: "점심·저녁" });
      expect(alert).not.toHaveBeenCalled();
      expect(server.savedRecipeBodies).toHaveLength(1);
      jest.clearAllMocks();
    }
  });

  it("3번: AI가 꺼진 사용자는 검사하지 않고 지금 폼 안내만", async () => {
    startDislikingServer();
    server.me = { ...server.me, aiEnabled: false };
    await openNew();
    expect(
      form().getByText("싫어하는 재료: 파프리카, 오이\n넣어도 저장은 됩니다."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(form().getByLabelText("이름"), "안심 덮밥");
    await save();
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.dislikedCheckBodies).toHaveLength(0);
  });

  it("재료 종류가 그대로인 수정(칼로리만)은 검사하지 않는다", async () => {
    startDislikingServer();
    await openEdit(11);
    await fireEvent.changeText(form().getByLabelText("칼로리"), "655");
    await save();
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.dislikedCheckBodies).toHaveLength(0);
    expect(server.savedRecipeBodies).toHaveLength(1);
  });

  it("5번: 판정을 기다리는 중 저장을 다시 눌러도 레시피는 하나", async () => {
    startDislikingServer();
    server.dislikedCheck = { status: "clean", ingredients: [] };
    await openNew();
    await fireEvent.changeText(form().getByLabelText("이름"), "안심 덮밥");
    let release = () => {};
    server.hold = new Promise((resolve) => {
      release = resolve;
    });
    const button = screen.getByRole("button", { name: "막대 저장" });
    await fireEvent.press(button);
    await fireEvent.press(button);
    server.hold = null;
    await act(async () => release());
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.dislikedCheckBodies).toHaveLength(1);
    expect(server.savedRecipeBodies).toHaveLength(1);
  });
});
