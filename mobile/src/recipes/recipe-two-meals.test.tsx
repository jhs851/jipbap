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

function useServer() {
  server = createFakeServer("2026-12-02");
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
}

const form = () => within(screen.getByTestId("recipe-form-screen"));

async function openList() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심·저녁" });
}

async function openNew() {
  await openList();
  await act(async () => router.push("/recipes/new"));
  await screen.findByRole("button", { name: "막대 저장" });
}

async function openEdit(id: number) {
  await openList();
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

async function blurWith(label: string, value: string) {
  await fireEvent(form().getByLabelText(label), "focus");
  await fireEvent.changeText(form().getByLabelText(label), value);
  await fireEvent(form().getByLabelText(label), "blur");
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-16 레시피 폼 두 끼 분량 (design-v3 38.1·38.2)", () => {
  it("1번: 켜면 영양·재료 머리말이 두 끼 몫, 한 끼 몫 칸 1,400 → 700, 저장하면 twoMeals", async () => {
    useServer();
    await openNew();
    const toggle = form().getByLabelText("두 끼 분량");
    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, "valueChange", true);
    expect(form().getByText("영양 (두 끼 몫)")).toBeOnTheScreen();
    expect(form().getByText("재료 (두 끼 몫)")).toBeOnTheScreen();
    expect(form().getByText("두 끼 몫을 넣으면 보입니다")).toBeOnTheScreen();
    await fireEvent.changeText(form().getByLabelText("칼로리"), "1400");
    await fireEvent.changeText(form().getByLabelText("단백질"), "101");
    expect(form().getByText("700 kcal · 단백질 51 g")).toBeOnTheScreen();
    await fireEvent.changeText(form().getByLabelText("이름"), "두부 김치찌개");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({ twoMeals: true });
  });

  it("2번: 간식이면 두 끼 칸이 없고 twoMeals를 보내지 않는다(거짓)", async () => {
    useServer();
    await openNew();
    await fireEvent.press(form().getByRole("button", { name: "간식" }));
    expect(form().queryByLabelText("두 끼 분량")).toBeNull();
  });

  it("3번: 두 끼 1,400 kcal은 한 끼 700으로 보아 점심 경고가 없다", async () => {
    useServer();
    await openNew();
    await fireEvent.press(form().getByRole("button", { name: "점심만" }));
    await fireEvent(form().getByLabelText("두 끼 분량"), "valueChange", true);
    await blurWith("칼로리", "1400");
    expect(form().queryByText(/목표 범위/)).toBeNull();
  });

  it("4번: 남은 끼니 칸이 있는 레시피에서 끄면 경고창, 끄기면 알림 줄", async () => {
    useServer();
    server.recipes = server.recipes.map((r) =>
      r.id === 11 ? { ...r, twoMeals: true, leftoverCellCount: 1 } : r,
    );
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_t, _m, buttons) => {
        queueMicrotask(() =>
          buttons?.find((b) => b.text === "끄기")?.onPress?.(),
        );
      });
    await openEdit(11);
    await fireEvent(form().getByLabelText("두 끼 분량"), "valueChange", false);
    await act(async () => {});
    expect(alert).toHaveBeenCalledWith(
      "두 끼 분량을 끌까요?",
      "이 레시피의 남은 끼니가 식단 1칸에 들어 있습니다. 끄고 저장하면 그 칸은 보통 끼니가 되고 재료가 장보기에 더해집니다.",
      expect.any(Array),
    );
    expect(
      await form().findByText(
        "지금 넣어 둔 재료 분량과 영양 값은 두 끼 몫입니다. 한 끼 몫으로 고쳐 저장해 주세요.",
      ),
    ).toBeOnTheScreen();
  });

  it("38.2: 목록에 두 끼 알약과 한 끼 칼로리", async () => {
    useServer();
    server.recipes = server.recipes.map((r) =>
      r.id === 11 ? { ...r, twoMeals: true, kcal: 1300 } : r,
    );
    await openList();
    expect(screen.getByText("점심만 · 소 · 한 끼 650 kcal")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("recipe-11")).getByText("두 끼"),
    ).toBeOnTheScreen();
  });
});
