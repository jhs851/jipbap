import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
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

/** 다음에 뜨는 경고창에서 이 단추를 누른다 (사람이 누르는 것처럼 다음 차례에). 뜬 경고창은 돌려준 mock에 남는다 */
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
  await screen.findByText("활성 2 / 전체 3");
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

async function openTrash() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes/trash" });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F3-14 레시피 삭제와 휴지통", () => {
  it("1번: 수정 폼 맨 아래 삭제 → 조합 수 변화가 든 확인 창 → 삭제하면 목록에서 빠지고 휴지통 칸이 생긴다", async () => {
    useServer();
    const alert = answerAlert("삭제");
    await openEdit(11);
    // 휴지통이 비어 있으면 목록에 휴지통 칸이 없다 (36.4)
    expect(screen.queryByTestId("recipe-trash-entry")).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    );
    expect(
      await screen.findByRole("button", { name: "휴지통, 1개" }),
    ).toBeOnTheScreen();
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("레시피를 삭제할까요?");
    expect(message).toBe(
      "소고기 안심 + 밥은 휴지통으로 옮겨지고, 휴지통에서 되살릴 수 있습니다. 이미 식단에 들어간 끼니는 그대로 남습니다. 삭제하면 하루 기준을 맞출 수 있는 하루 조합이 141가지에서 120가지로 줄어듭니다.",
    );
    expect(screen.queryByText("소고기 안심 + 밥")).toBeNull();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(server.calls).toContain("PUT /api/recipes/11/hidden");
  });

  it("1번: 삭제 뒤 목록 다시 읽기가 실패해도(느린 망·끊김) 돌아온 목록에 지운 레시피가 없고 개수도 줄어 있다 (심바 실기기 빌드 5)", async () => {
    useServer();
    answerAlert("삭제");
    await openEdit(11);
    // 목록은 이미 읽어 둔 상태. 삭제 뒤 다시 읽기만 실패한다
    server.failRecipes = true;
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    );
    expect(
      await screen.findByRole("button", { name: "휴지통, 1개" }),
    ).toBeOnTheScreen();
    expect(
      await screen.findByText(/^새로 불러오지 못했습니다\./),
    ).toBeOnTheScreen();
    expect(screen.queryByText("소고기 안심 + 밥")).toBeNull();
    expect(screen.getByText("활성 1 / 전체 2")).toBeOnTheScreen();
    expect(server.calls).toContain("PUT /api/recipes/11/hidden");
  });

  it("1번: 확인 창에서 취소하면 그대로다", async () => {
    useServer();
    const alert = answerAlert("취소");
    await openEdit(11);
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    );
    await act(async () => {});
    expect(alert).toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeEnabled();
    expect(server.calls).not.toContain("PUT /api/recipes/11/hidden");
  });

  it("2번: 삭제하면 조합 수가 0이 되는 레시피는 강한 경고, 그래도 삭제하면 숨겨진다", async () => {
    useServer();
    server.hidePreview = { current: 12, afterHide: 0 };
    const alert = answerAlert("그래도 삭제");
    await openEdit(31);
    await fireEvent.press(
      screen.getByRole("button", { name: "셰이크 2스쿱 + 바나나 삭제" }),
    );
    await screen.findByTestId("recipe-trash-entry");
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("삭제하면 하루 기준을 맞출 수 없게 됩니다");
    expect(message).toBe(
      "셰이크 2스쿱 + 바나나를 삭제하면 하루 기준을 맞출 수 있는 하루 조합이 12가지에서 0가지가 됩니다. 새로 짜면 모든 날이 기준을 벗어난 채 가장 가까운 메뉴로 채워집니다. 휴지통으로 옮겨지고 되살릴 수 있습니다.",
    );
    expect(server.recipes.find((recipe) => recipe.id === 31)?.hiddenAt).toBe(
      server.hideAt,
    );
  });

  it("3번: 조합 수를 읽지 못하면 숫자 없는 확인 창, 삭제가 실패하면 폼에 실패 문구가 남는다", async () => {
    useServer();
    server.hidePreview = null;
    const alert = answerAlert("삭제");
    await openEdit(11);
    server.failWrites = true;
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    );
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(alert.mock.calls[0]?.[1]).toBe(
      "소고기 안심 + 밥은 휴지통으로 옮겨지고, 휴지통에서 되살릴 수 있습니다. 이미 식단에 들어간 끼니는 그대로 남습니다.",
    );
    expect(screen.getByRole("button", { name: "막대 저장" })).toBeEnabled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("고친 것이 있는 폼에서 삭제하면 확인 창 끝에 고친 내용이 사라진다는 문장이 붙는다", async () => {
    useServer();
    const alert = answerAlert("취소");
    await openEdit(11);
    await fireEvent.changeText(screen.getByLabelText("이름"), "안심 덮밥");
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 삭제" }),
    );
    await act(async () => {});
    expect(String(alert.mock.calls[0]?.[1])).toMatch(
      /저장하지 않은 고친 내용은 사라집니다\.$/,
    );
  });

  it("4번: 휴지통에서 되살리면 칸이 사라지고 완료 알림, 활성 상태 그대로 목록에 돌아온다", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 12 ? { ...recipe, hiddenAt: server.hideAt } : recipe,
    );
    await openTrash();
    expect(
      await screen.findByLabelText(
        "제육볶음 + 밥, 비활성, 점심만, 12월 2일 수요일 삭제",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "제육볶음 + 밥 되살리기" }),
    );
    expect(
      await screen.findByText(
        "제육볶음 + 밥을 되살렸습니다. 레시피 목록에 다시 보입니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("휴지통이 비어 있습니다")).toBeOnTheScreen();
    expect(Haptics.impactAsync).toHaveBeenCalled();
    const restored = server.recipes.find((recipe) => recipe.id === 12);
    expect(restored?.hiddenAt).toBeNull();
    expect(restored?.isActive).toBe(false);
  });

  it("5번: 쓰인 적 없는 레시피는 완전히 삭제 → 확인하면 사라진다. 쓰인 적 있는 레시피는 누를 수 없고 이유가 보인다", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11 || recipe.id === 21
        ? { ...recipe, hiddenAt: server.hideAt }
        : recipe,
    );
    server.usedRecipeIds = [21];
    const alert = answerAlert("완전히 삭제");
    await openTrash();
    await screen.findByTestId("trash-21");
    screen.getByText(
      "휴지통의 레시피는 새로 짜기와 교체 후보에 나오지 않습니다. 되살리면 레시피 목록의 원래 자리로 돌아갑니다. 휴지통은 저절로 비워지지 않습니다.",
    );
    expect(
      screen.getByRole("button", { name: "돼지 목살 구이 + 밥 완전히 삭제" }),
    ).toBeDisabled();
    expect(
      screen.getByText("식단 기록에 있어 휴지통에만 둘 수 있습니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 완전히 삭제" }),
    );
    expect(
      await screen.findByText("소고기 안심 + 밥을 완전히 삭제했습니다."),
    ).toBeOnTheScreen();
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("완전히 삭제할까요?");
    expect(message).toBe(
      "소고기 안심 + 밥을 지웁니다. 되돌릴 수 없습니다. 레시피에 쓴 재료와 저장한 쿠팡 상품은 남습니다.",
    );
    expect(server.recipes.some((recipe) => recipe.id === 11)).toBe(false);
    expect(screen.getByTestId("trash-21")).toBeOnTheScreen();
  });

  it("완전히 삭제 거절(쓰인 적 있음)이면 실패 문구가 보이고 다시 읽어 자물쇠 줄이 생긴다", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11 ? { ...recipe, hiddenAt: server.hideAt } : recipe,
    );
    answerAlert("완전히 삭제");
    await openTrash();
    await screen.findByTestId("trash-11");
    // 화면을 연 뒤 다른 기기에서 식단에 들어감
    server.usedRecipeIds = [11];
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 완전히 삭제" }),
    );
    expect(
      await screen.findByText(
        "식단 기록에 있어 완전히 삭제할 수 없습니다. 휴지통에만 둘 수 있습니다.",
      ),
    ).toBeOnTheScreen();
    expect(
      await screen.findByText("식단 기록에 있어 휴지통에만 둘 수 있습니다."),
    ).toBeOnTheScreen();
  });

  it("되살리기가 실패하면(오프라인) 칸이 그대로이고 실패 문구", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 11 ? { ...recipe, hiddenAt: server.hideAt } : recipe,
    );
    await openTrash();
    await screen.findByTestId("trash-11");
    server.failWrites = true;
    await fireEvent.press(
      screen.getByRole("button", { name: "소고기 안심 + 밥 되살리기" }),
    );
    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("trash-11")).toBeOnTheScreen();
  });

  it("두 끼 레시피면 휴지통 칸 이름 뒤에 두 끼 알약 (design-v3 36.4)", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) =>
      recipe.id === 12
        ? { ...recipe, hiddenAt: server.hideAt, twoMeals: true }
        : recipe,
    );
    await openTrash();
    expect(
      await screen.findByLabelText(
        "제육볶음 + 밥, 두 끼, 비활성, 점심만, 12월 2일 수요일 삭제",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("두 끼")).toBeOnTheScreen();
  });

  it("7번: 빈 휴지통 화면", async () => {
    useServer();
    await openTrash();
    expect(await screen.findByText("휴지통이 비어 있습니다")).toBeOnTheScreen();
    expect(
      screen.getByText("삭제한 레시피가 여기에 모입니다."),
    ).toBeOnTheScreen();
  });

  it("휴지통 읽기 실패는 오류 화면", async () => {
    useServer();
    server.failTrash = true;
    await openTrash();
    expect(
      await screen.findByText("화면을 불러오지 못했습니다"),
    ).toBeOnTheScreen();
  });

  it("레시피가 0개여도 휴지통에 레시피가 있으면 빈 화면 아래 휴지통 칸", async () => {
    useServer();
    server.recipes = server.recipes.map((recipe) => ({
      ...recipe,
      hiddenAt: server.hideAt,
    }));
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });
    await screen.findByText("레시피가 없습니다");
    expect(
      await screen.findByRole("button", { name: "휴지통, 4개" }),
    ).toBeOnTheScreen();
  });
});
