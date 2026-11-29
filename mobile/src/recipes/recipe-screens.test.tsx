import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { showOptionsSheet } from "../ui/show-options-sheet";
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

// 목록에서 고르기 칸의 대신 그리기(동작 시트). 테스트가 고를 항목을 정한다.
jest.mock("../ui/show-options-sheet", () => ({ showOptionsSheet: jest.fn() }));
const showOptionsSheetMock = jest.mocked(showOptionsSheet);

// 막대 단추(Stack.Toolbar)는 시스템이 그려 테스트 화면에 나오지 않는다. 같은 동작을 보통 버튼으로 그린다.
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

/** 폼의 입력 칸 (테스트에서는 탭 화면이 모두 그려져 설정 화면의 같은 이름 칸과 구분한다) */
const form = () => within(screen.getByTestId("recipe-form-screen"));
const formField = (label: string) => form().getByLabelText(label);

/** 목록에서 고르기: 다음에 열리는 시트에서 이 글자의 항목을 고른다 */
function pickNext(label: string) {
  showOptionsSheetMock.mockImplementationOnce((labels, onPick) =>
    onPick(labels.indexOf(label)),
  );
}

async function openList() {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심" });
}

async function openEdit(id: number) {
  await renderRouter(APP_DIR, { initialUrl: "/recipes" });
  await screen.findByRole("header", { name: "점심" });
  await act(async () => router.push(`/recipes/${id}`));
  await screen.findByRole("button", { name: "막대 저장" });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("F2-10 1번 (v1 F-08) 레시피 목록과 비활성화", () => {
  it("1번: 슬롯 묶음 점심·저녁·간식, 활성/전체 수, 칸마다 이름·주 단백질·칼로리·단백질", async () => {
    useServer();
    await openList();

    expect(screen.getByText("활성 1 / 전체 2")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "저녁" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "간식" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "소고기 안심 + 밥, 소, 650 kcal, 단백질 53 g",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "셰이크 2스쿱 + 바나나, 340 kcal, 단백질 50 g",
      }),
    ).toBeOnTheScreen();
  });

  it("2번: 비활성 레시피는 비활성 알약과 이름으로 구분된다. 폼에서 비활성화하면 목록으로 돌아와 비활성으로 보인다", async () => {
    useServer();
    await openList();
    expect(
      screen.getByRole("button", {
        name: "제육볶음 + 밥, 비활성, 돼지, 700 kcal, 단백질 45 g",
      }),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: /^소고기 안심 \+ 밥,/ }),
    );
    await screen.findByText(/지금은 활성입니다/);
    await fireEvent.press(screen.getByRole("button", { name: "비활성화" }));

    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 비활성, 소, 650 kcal, 단백질 53 g",
    });
    expect(server.calls).toContain("PUT /api/recipes/11/active");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("3번: 비활성 레시피를 다시 활성화하면 일반 상태로 돌아온다", async () => {
    useServer();
    await openEdit(12);
    expect(screen.getByText(/지금은 비활성입니다/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "다시 활성화" }));

    await screen.findByRole("button", {
      name: "제육볶음 + 밥, 돼지, 700 kcal, 단백질 45 g",
    });
  });
});

describe("F2-10 2번 빈 목록과 오류 화면", () => {
  it("레시피가 0개면 빈 화면과 레시피 추가 버튼", async () => {
    useServer();
    server.recipes = [];
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });

    await screen.findByText("레시피가 없습니다");
    expect(
      screen.getByText("레시피를 추가해야 식단을 짤 수 있습니다."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "레시피 추가" }));
    await screen.findByRole("button", { name: "막대 저장" });
  });

  it("목록 읽기에 실패하면 오류 화면", async () => {
    useServer();
    server.failRecipes = true;
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });

    await screen.findByText("화면을 불러오지 못했습니다");
  });
});

describe("F2-11 1번 (v1 F-09) 추가와 수정", () => {
  it("1·4·7·8번(추가): 슬롯을 고르고 값과 재료를 넣어 저장하면 목록 저녁 묶음에 나온다. 탄수화물·지방 칸은 없다", async () => {
    useServer();
    await openList();
    await act(async () => router.push("/recipes/new"));
    await screen.findByRole("button", { name: "막대 저장" });

    // 8번: 추가 폼은 슬롯을 고른다
    await fireEvent.press(form().getByRole("button", { name: "저녁" }));
    await fireEvent.changeText(screen.getByLabelText("이름"), "테스트 닭다리");
    pickNext("닭");
    await fireEvent.press(
      screen.getByRole("button", { name: "주 단백질, 고르기" }),
    );
    await fireEvent.changeText(formField("칼로리"), "700");
    await fireEvent.changeText(formField("단백질"), "60");
    pickNext("현미밥");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 고르기" }),
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "1");
    // 4번: 탄수화물·지방 칸이 없다 / 7번: 싫어하는 재료 안내
    expect(screen.queryByLabelText("탄수화물")).toBeNull();
    expect(
      screen.getByText(
        "김치·양파·마늘·김·숙주를 뺀 채소는 싫어하는 재료입니다. 넣어도 저장은 됩니다.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "테스트 닭다리, 닭, 700 kcal, 단백질 60 g",
    });
    expect(server.savedRecipeBodies[0]).toMatchObject({
      slot: "dinner",
      name: "테스트 닭다리",
      mainProtein: "chicken",
      kcal: "700",
      proteinG: "60",
      ingredients: [{ kind: "existing", ingredientId: "5", amount: "1" }],
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("2·8번(수정): 슬롯은 글자로만 보이고 안내가 있다. 칼로리를 680으로 고쳐 저장하면 목록에 680", async () => {
    useServer();
    await openEdit(11);
    expect(
      screen.getByText(
        "슬롯은 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(form().queryByRole("button", { name: "저녁" })).toBeNull();

    await fireEvent.changeText(formField("칼로리"), "680");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByRole("button", {
      name: "소고기 안심 + 밥, 소, 680 kcal, 단백질 53 g",
    });
    // 수정에서는 슬롯을 보내지 않는다 (L2)
    expect(server.savedRecipeBodies[0]).not.toHaveProperty("slot");
  });

  it("3번: 칼로리를 비우고 저장하면 저장되지 않고 칼로리 칸 아래 문구와 폼 맨 위 알림, 진동 error", async () => {
    useServer();
    server.recipeRefusal = {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "kcal", code: "required" }],
      lineErrors: [],
      carbFatErrors: [],
    };
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "");

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("칼로리를 입력해 주세요.");
    expect(
      screen.getByText("입력을 확인해 주세요. 고칠 곳이 1곳 있습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("recipe-form-screen")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error,
    );
  });

  it("5번: 새 재료 만들기를 고르면 이름·카테고리·단위·쿠팡 검색어·분량 칸이 나오고 새 재료로 보낸다", async () => {
    useServer();
    await openEdit(21);
    pickNext("새 재료 만들기");

    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 재료, 목살" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 새 재료 이름"),
      "닭다리살",
    );
    pickNext("단백질");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 카테고리, 고르기" }),
    );
    pickNext("g");
    await fireEvent.press(
      screen.getByRole("button", { name: "재료 1 단위, 고르기" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 쿠팡 검색어"),
      "닭다리살 정육",
    );
    await fireEvent.changeText(screen.getByLabelText("재료 1 분량"), "250");
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "new",
          name: "닭다리살",
          category: "protein",
          unit: "g",
          coupangQuery: "닭다리살 정육",
          amount: "250",
        },
      ],
    });
  });

  it("6번: 기존 재료의 쿠팡 검색어를 고치기로 바꾸면 그 검색어를 함께 보낸다. 분량 없는 재료는 분량 없음", async () => {
    useServer();
    await openEdit(12);
    expect(screen.getByText("분량 없음 · 상시 재고")).toBeOnTheScreen();

    await fireEvent.press(
      within(screen.getByTestId("ingredient-line-line-0")).getByRole("button", {
        name: "고치기",
      }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("재료 1 쿠팡 검색어"),
      "돼지 앞다리 제육용",
    );
    expect(
      screen.getByText(
        "이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다. 비우면 재료 이름으로 검색합니다.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await waitFor(() => expect(server.savedRecipeBodies).toHaveLength(1));
    expect(server.savedRecipeBodies[0]).toMatchObject({
      ingredients: [
        {
          kind: "existing",
          ingredientId: "3",
          amount: "180",
          coupangQuery: "돼지 앞다리 제육용",
        },
        { kind: "existing", ingredientId: "1", amount: null },
      ],
    });
  });

  it("재료 빼기와 재료 추가", async () => {
    useServer();
    await openEdit(11);

    await fireEvent.press(screen.getByRole("button", { name: "안심 빼기" }));
    expect(screen.queryByRole("button", { name: "안심 빼기" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "재료 추가" }));
    expect(
      screen.getByRole("button", { name: "재료 2 재료, 고르기" }),
    ).toBeOnTheScreen();
  });

  it("저장이 예상 못 한 오류로 실패하면 입력값이 남고 폼 맨 위에 저장 실패 문구", async () => {
    useServer();
    server.failWrites = true;
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "681");

    await fireEvent.press(screen.getByRole("button", { name: "막대 저장" }));

    await screen.findByText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    expect(formField("칼로리").props.value).toBe("681");
  });
});

describe("F2-11 공통 조건: 빠르게 두 번 누름", () => {
  it("저장을 빠르게 두 번 누르면 한 번만 저장한다", async () => {
    useServer();
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "682");
    const save = screen.getByRole("button", { name: "막대 저장" });

    await fireEvent.press(save);
    await fireEvent.press(save);

    await screen.findByRole("header", { name: "점심" });
    expect(
      server.calls.filter((call) => call === "PUT /api/recipes/11"),
    ).toHaveLength(1);
  });
});

describe("F2-11 3번 / 4.6 떠나기", () => {
  it("입력하던 중 설정 탭에 다녀와도 값이 남는다", async () => {
    useServer();
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "690");

    await act(async () => router.navigate("/settings"));
    await act(async () => router.navigate("/recipes/11"));

    expect(formField("칼로리").props.value).toBe("690");
  });

  it("고친 것이 있는데 돌아가려 하면 경고창, 버리기를 눌러야 목록으로 간다", async () => {
    useServer();
    const alert = jest
      .spyOn(Alert, "alert")
      .mockImplementation((_title, _message, buttons) => {
        // 사람이 경고창의 버튼을 누르는 것처럼 다음 차례에 누른다
        queueMicrotask(() => buttons?.[1]?.onPress?.());
      });
    await openEdit(11);
    await fireEvent.changeText(formField("칼로리"), "690");

    await act(async () => router.back());

    expect(alert).toHaveBeenCalledWith(
      "입력한 내용을 버릴까요?",
      "저장하지 않은 내용이 사라집니다.",
      [
        { text: "계속 입력", style: "cancel" },
        expect.objectContaining({ text: "버리기", style: "destructive" }),
      ],
    );
    await screen.findByRole("header", { name: "점심" });
  });

  it("고친 것이 없으면 경고창 없이 돌아간다", async () => {
    useServer();
    const alert = jest.spyOn(Alert, "alert");
    await openEdit(11);

    await act(async () => router.back());

    expect(alert).not.toHaveBeenCalled();
    await screen.findByRole("header", { name: "점심" });
  });

  it("없는 레시피는 레시피를 찾을 수 없습니다", async () => {
    useServer();
    await renderRouter(APP_DIR, { initialUrl: "/recipes" });
    await screen.findByRole("header", { name: "점심" });
    await act(async () => router.push("/recipes/999"));

    await screen.findByText("레시피를 찾을 수 없습니다");
    expect(
      screen.getByRole("button", { name: "레시피 목록으로" }),
    ).toBeOnTheScreen();
  });
});
