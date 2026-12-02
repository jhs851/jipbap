import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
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

describe("F3-15 끼니 고르기와 레시피 목록 (design-v3 37장)", () => {
  it("8번: 목록은 점심·저녁 묶음 하나와 간식, 같은 레시피는 한 번, 묶음 안은 서버가 준 가나다순", async () => {
    useServer();
    server.recipes = [
      ...server.recipes,
      {
        ...server.recipes[0],
        id: 13,
        name: "가지 덮밥",
        meals: ["lunch", "dinner"],
        isActive: true,
      },
    ];
    await openList();
    expect(screen.getAllByRole("header").map((h) => h.props.children)).toEqual(
      expect.arrayContaining(["점심·저녁", "간식"]),
    );
    expect(screen.queryByRole("header", { name: "점심" })).toBeNull();
    expect(screen.getByText("활성 3 / 전체 4")).toBeOnTheScreen();
    const names = screen
      .getAllByTestId(/^recipe-\d+$/)
      .map((row) => String(row.props.accessibilityLabel).split(",")[0]);
    expect(names).toEqual([
      "가지 덮밥",
      "돼지 목살 구이 + 밥",
      "소고기 안심 + 밥",
      "제육볶음 + 밥",
      "셰이크 2스쿱 + 바나나",
    ]);
    expect(screen.getByText("점심·저녁 · 소 · 650 kcal")).toBeOnTheScreen();
    expect(screen.getByText("저녁만 · 돼지 · 695 kcal")).toBeOnTheScreen();
    // 간식 묶음은 끼니 글자 없이
    expect(screen.getByText("340 kcal")).toBeOnTheScreen();
  });

  it("1번·8번: 새 폼은 점심·저녁이 골라져 있고, 그대로 저장하면 목록에 점심·저녁, 다시 열면 점심·저녁", async () => {
    useServer();
    await openNew();
    expect(
      form().getByRole("button", { name: "점심·저녁", selected: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "새로 짜기와 교체는 고른 끼니에만 이 레시피를 넣습니다. 간식으로 만든 레시피는 나중에 점심·저녁으로 바꿀 수 없습니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.changeText(form().getByLabelText("이름"), "닭갈비 + 밥");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      meals: ["lunch", "dinner"],
    });
    const saved = server.recipes.find((r) => r.name === "닭갈비 + 밥");
    expect(saved?.meals).toEqual(["lunch", "dinner"]);
    await act(async () => router.push(`/recipes/${saved?.id}`));
    expect(
      await screen.findByRole("button", { name: "점심·저녁", selected: true }),
    ).toBeOnTheScreen();
  });

  it("2번: 수정 폼에서 점심·저녁 → 저녁만으로 저장하면 다시 열 때 저녁만. 간식 레시피 폼은 끼니를 고를 수 없다", async () => {
    useServer();
    server.recipes = server.recipes.map((r) =>
      r.id === 11 ? { ...r, meals: ["lunch", "dinner"] } : r,
    );
    await openEdit(11);
    await fireEvent.press(form().getByRole("button", { name: "저녁만" }));
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    await screen.findByRole("header", { name: "점심·저녁" });
    expect(server.savedRecipeBodies[0]).toMatchObject({ meals: ["dinner"] });
    await act(async () => router.push("/recipes/11"));
    expect(
      await screen.findByRole("button", { name: "저녁만", selected: true }),
    ).toBeOnTheScreen();

    await act(async () => router.push("/recipes/31"));
    await screen.findByText(
      "간식 레시피는 끼니를 바꿀 수 없습니다. 점심·저녁에 쓰려면 새 레시피로 추가해 주세요.",
    );
    expect(form().queryByRole("button", { name: "점심·저녁" })).toBeNull();
  });

  it("3번: 서버가 끼니 없음으로 거절하면 끼니 묶음 아래 문구, 입력이 남는다", async () => {
    useServer();
    server.recipeRefusal = {
      ok: false,
      reason: "invalid_input",
      errors: [],
      lineErrors: [],
      carbFatErrors: [],
      lineNutritionErrors: [],
      stepsErrors: [],
      mealsErrors: [{ field: "meals", code: "required" }],
    };
    await openNew();
    await fireEvent.changeText(form().getByLabelText("이름"), "닭갈비 + 밥");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    expect(await screen.findByText("끼니를 골라 주세요.")).toBeOnTheScreen();
    expect(
      screen.getByText("입력을 확인해 주세요. 고칠 곳이 1곳 있습니다."),
    ).toBeOnTheScreen();
    expect(form().getByLabelText("이름").props.value).toBe("닭갈비 + 밥");
  });

  it("4번: 점심·저녁·칼로리 760이면 저녁 경고만, 750으로 고치면 사라진다", async () => {
    useServer();
    await openNew();
    await blurWith("칼로리", "760");
    expect(
      form().getByText(
        "저녁 목표 범위 625~755 kcal를 벗어납니다. 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByText(/점심 목표 범위/)).toBeNull();
    await blurWith("칼로리", "750");
    expect(form().queryByText(/목표 범위/)).toBeNull();
  });

  it("6번: 비행기 모드에서 저장하면 실패 문구, 고른 끼니가 남는다", async () => {
    useServer();
    await openNew();
    await fireEvent.press(form().getByRole("button", { name: "점심만" }));
    server.failWrites = true;
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(
      form().getByRole("button", { name: "점심만", selected: true }),
    ).toBeOnTheScreen();
  });
});
