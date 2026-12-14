import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import { Alert } from "react-native";
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import type {
  FieldChange,
  SettingsAction,
} from "../../../domain/assistant-settings-action.ts";
import type { RecipeFormToolbar } from "../recipes/recipe-form-toolbar";
import {
  exampleIngredients,
  exampleRecipes,
} from "../recipes/testing/recipe-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { writeAssistantDraft } from "./assistant-draft";
import { clearSettingsAppliedNotice } from "./settings-applied-notice";
import {
  type AssistantFake,
  createAssistantFake,
  installAssistantFake,
} from "./testing/assistant-fake";
import { openSheet, openUnlockedApp, sendText } from "./testing/open-assistant";
import { note, proposalOf } from "./testing/proposal-fixtures";
import { resetSecureStore } from "./testing/secure-store-mock";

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
  nativeAvailability: { symbols: false, expoUi: false, secureStore: true },
}));
jest.mock("../navigation/app-tabs", () =>
  jest.requireActual("./testing/app-tabs-with-bar"),
);
jest.mock("expo-secure-store", () =>
  jest.requireActual("./testing/secure-store-mock"),
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));
jest.mock("expo-haptics", () => ({
  ...jest.requireActual<typeof import("expo-haptics")>("expo-haptics"),
  notificationAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
}));
jest.mock("../recipes/recipe-form-toolbar", () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    RecipeFormToolbar: ({
      onSave,
    }: Parameters<typeof RecipeFormToolbar>[0]) => (
      <Pressable accessibilityRole="button" onPress={onSave}>
        <Text>막대 저장</Text>
      </Pressable>
    ),
  };
});

const WEEK = "2026-12-07";
const SETTINGS_FOOTER =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 하루 상태는 바뀐 기준으로 바로 다시 판정됩니다.";

function settingsLine(
  id: string,
  action: SettingsAction,
  fields: FieldChange[],
): AssistantProposalLine {
  return {
    id,
    notices: [],
    preview: {
      action,
      outcome: { ok: true },
      change: [],
      basis: { before: `${id}-before`, after: `${id}-after` },
      fields,
    },
  } as unknown as AssistantProposalLine;
}

/** B2-29 1번: "칼로리 기준 2,000으로 바꿔 줘" */
const KCAL_LINE = settingsLine(
  "kcal",
  {
    type: "save_settings",
    dailyKcal: 2000,
    dailyProteinG: 165,
    cheatWeekday: "sun",
    cheatSlot: "lunch",
  },
  [{ field: "dailyKcal", before: 1800, after: 2000 }],
);

/** B2-29 6번: "제육볶음 빼 줘" (테스트 레시피 12 = 제육볶음 + 밥) */
const JEYUK_OFF_LINE = settingsLine(
  "jeyuk",
  { type: "set_recipe_active", recipeId: 12, isActive: false },
  [{ field: "isActive", before: true, after: false }],
);

let server: FakeServer;
let fake: AssistantFake;
let alert: jest.SpiedFunction<typeof Alert.alert>;

beforeEach(() => {
  // 앞 테스트가 설정 탭에서 끝나면(탭 blur 없음) 모듈의 완료 알림이 남아 다음 테스트의 설정 화면에도 보인다
  clearSettingsAppliedNotice();
  writeAssistantDraft("");
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  server.recipes = exampleRecipes();
  server.ingredients = exampleIngredients();
  installFakeServer(server);
  fake = createAssistantFake();
  installAssistantFake(fake, server);
  jest.mocked(Haptics.notificationAsync).mockClear();
});

afterEach(() => alert.mockRestore());

const lineTexts = () =>
  screen.getAllByTestId("assistant-line").map((item) =>
    within(item)
      .queryAllByText(/.+/)
      .map((text) => text.props.children)
      .filter((text) => text !== "✓"),
  );

describe("F2-35 1·4번 칼로리 기준 줄 (18.1, 18.2)", () => {
  it("1번: 확인 화면에 하루 칼로리 기준 1,800 → 2,000 kcal 줄과 설정 꼬리말", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");

    expect(await screen.findByText("하루 칼로리 기준")).toBeOnTheScreen();
    expect(screen.getByText("1,800 → 2,000 kcal")).toBeOnTheScreen();
    expect(screen.getByText(SETTINGS_FOOTER)).toBeOnTheScreen();
  });

  it("1번: 적용하면 시트가 닫히고 설정 탭의 칼로리가 2000, 저장 단추 아래 완료 알림, 진동 success", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await screen.findByLabelText("칼로리");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.applyBodies[0]?.lines[0]?.action).toMatchObject({
      type: "save_settings",
      dailyKcal: 2000,
    });
    await waitFor(() =>
      expect(screen.getByLabelText("칼로리")).toHaveProp("value", "2000"),
    );
    expect(
      screen.getByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
  });

  it("18.2: 입력 중인 설정이 있어도 적용한 칸은 서버 값, 다른 칸의 입력은 남는다", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await fireEvent.changeText(await screen.findByLabelText("칼로리"), "1900");
    await fireEvent.changeText(screen.getByLabelText("단백질"), "170");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("칼로리")).toHaveProp("value", "2000"),
    );
    expect(screen.getByLabelText("단백질")).toHaveProp("value", "170");
    expect(
      screen.getByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
  });

  it("다른 탭에서 적용해도 설정 탭으로 간다", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );

    expect(
      await screen.findByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("칼로리")).toHaveProp("value", "2000");
  });

  it("4번: 취소하면 설정은 1,800 그대로", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await screen.findByLabelText("칼로리");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");
    await fireEvent.press(await screen.findByRole("button", { name: "취소" }));

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(fake.applyBodies).toHaveLength(0);
    expect(server.settings.dailyKcal).toBe(1800);
    expect(screen.getByLabelText("칼로리")).toHaveProp("value", "1800");
  });

  it("5번: 적용이 예상 못 한 오류로 실패하면 시트 그대로 저장 실패 문구 (F2-25 5번)", async () => {
    fake.proposal = proposalOf([KCAL_LINE]);
    fake.applyResult = { status: 500 };
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await openSheet();
    await sendText("칼로리 기준 2,000으로 바꿔 줘");
    await fireEvent.press(
      await screen.findByRole("button", { name: "적용 (1)" }),
    );

    expect(
      await screen.findByText(
        "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
    expect(server.settings.dailyKcal).toBe(1800);
  });
});

describe("F2-35 2번 레시피 비활성화 줄", () => {
  it("제육볶음 + 밥 비활성화 줄, 적용하면 레시피 탭 목록 위 완료 알림과 비활성 모양", async () => {
    fake.proposal = proposalOf([JEYUK_OFF_LINE]);
    await openUnlockedApp(WEEK, "2026-12-09");
    await openSheet();
    await sendText("제육볶음 빼 줘");

    expect(await screen.findByText("제육볶음 + 밥 비활성화")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "새로 짜기와 교체 후보에 나오지 않습니다. 이미 저장된 식단에는 그대로 남습니다.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(SETTINGS_FOOTER)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (1)" }));

    expect(
      await screen.findByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    expect(server.recipes.find((recipe) => recipe.id === 12)?.isActive).toBe(
      false,
    );
    await waitFor(() =>
      expect(screen.getAllByText("비활성").length).toBeGreaterThan(0),
    );
  });

  it("18.2: 그 레시피의 수정 폼이 열려 있으면 폼은 그대로, 폼 맨 위에 알림", async () => {
    fake.proposal = proposalOf([
      settingsLine(
        "kcal-recipe",
        {
          type: "update_recipe",
          recipeId: 11,
          input: {
            name: "소고기 안심 + 밥",
            mainProtein: "beef",
            slot: "lunch",
            kcal: 680,
            proteinG: 53,
            carbG: null,
            fatG: null,
            ingredients: [],
          },
        },
        [{ field: "kcal", before: 650, after: 680 }],
      ),
    ]);
    await openUnlockedApp(WEEK, "2026-12-09", "/recipes");
    await screen.findByRole("header", { name: "점심·저녁" });
    await act(async () => router.push("/recipes/11"));
    await screen.findByRole("button", { name: "막대 저장" });
    await fireEvent.changeText(
      within(screen.getByTestId("recipe-form-screen")).getByLabelText("칼로리"),
      "700",
    );
    await openSheet();
    await sendText("소고기 안심 + 밥 칼로리 680으로");

    expect(await screen.findByText("칼로리 650 → 680 kcal")).toBeOnTheScreen();
    expect(
      within(screen.getByTestId("assistant-line")).getByText(
        "소고기 안심 + 밥",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (1)" }));

    expect(
      await screen.findByText(
        "말로 시키기로 이 레시피가 바뀌었습니다. 지금 폼의 값으로 저장하면 그 변경을 덮습니다. 뒤로 가서 다시 열면 바뀐 값이 보입니다.",
      ),
    ).toBeOnTheScreen();
    const form = within(screen.getByTestId("recipe-form-screen"));
    expect(form.getByLabelText("칼로리")).toHaveProp("value", "700");
  });
});

describe("F2-35 3번 사유 문구 (18.1)", () => {
  it.each([
    [
      "칼로리 기준 999로",
      note("invalid_input", {
        fieldErrors: [{ field: "dailyKcal", code: "out_of_range" }],
      }),
      "칼로리는 1,000~5,000 kcal 사이로 입력해 주세요.",
    ],
    [
      "단백질 401로",
      note("invalid_input", {
        fieldErrors: [{ field: "dailyProteinG", code: "out_of_range" }],
      }),
      "단백질은 30~400 g 사이로 입력해 주세요.",
    ],
    [
      "칼로리 1800.5로",
      note("invalid_input", {
        fieldErrors: [{ field: "dailyKcal", code: "not_integer" }],
      }),
      "칼로리는 숫자만 입력해 주세요.",
    ],
    [
      "치팅 간식으로",
      note("invalid_input", {
        fieldErrors: [{ field: "cheatSlot", code: "invalid_choice" }],
      }),
      "치팅밀 끼니는 점심이나 저녁만 고를 수 있습니다.",
    ],
    [
      "김치 상시 재고에서 빼 줘",
      note("not_removable", { quote: "김치" }),
      "기본 품목은 해제할 수 없습니다.",
    ],
    [
      "점심 알림 10시로",
      note("invalid_input", {
        fieldErrors: [{ field: "lunch.time", code: "out_of_range" }],
      }),
      "점심 평가 요청 시각은 오전 11시부터 오후 4시 사이로 정할 수 있습니다.",
    ],
    [
      "저녁 알림 5시 반으로",
      note("invalid_input", {
        fieldErrors: [{ field: "dinner.time", code: "out_of_range" }],
      }),
      "저녁 평가 요청 시각은 오후 6시부터 오후 11시 30분 사이로 정할 수 있습니다.",
    ],
    [
      "점심 1시 15분",
      note("invalid_input", {
        fieldErrors: [{ field: "lunch.time", code: "not_on_step" }],
      }),
      "평가 요청 시각은 30분 단위로 정할 수 있습니다. 예: 오후 1시, 오후 1시 30분",
    ],
    [
      "목살 레시피 칼로리 바꿔 줘",
      note("recipe_ambiguous", {
        quote: "목살",
        candidates: [
          { name: "돼지 목살 구이 + 밥", slot: "lunch" },
          { name: "돼지 목살 구이 + 밥", slot: "dinner" },
        ],
      }),
      '"목살"이 든 레시피가 여럿입니다: 돼지 목살 구이 + 밥 (점심), 돼지 목살 구이 + 밥 (저녁). 레시피 이름을 넣어 다시 말해 주세요.',
    ],
    [
      "칼로리 1,800으로",
      note("already_set", {
        currentValues: [{ field: "dailyKcal", value: 1800 }],
      }),
      "하루 칼로리 기준은 이미 1,800 kcal입니다.",
    ],
    [
      "점심 평가 알림 2시로",
      note("already_set", {
        currentValues: [{ field: "lunch.time", value: "14:00" }],
      }),
      "점심 평가 요청 시각은 이미 오후 2:00입니다.",
    ],
    [
      "제육볶음 다시 써 줘",
      note("already_set", {
        quote: "제육볶음",
        currentValues: [{ field: "isActive", value: true }],
      }),
      "제육볶음 레시피는 이미 활성입니다.",
    ],
    [
      "싫어하는 재료 비워 줘",
      note("already_set", {
        currentValues: [{ field: "dislikedIngredients", value: "" }],
      }),
      "싫어하는 재료는 이미 (비움)입니다.",
    ],
    [
      "버섯 상시 재고에 넣어 줘",
      note("ingredient_not_found", { quote: "버섯" }),
      '"버섯" 재료를 찾지 못했습니다. 재료 이름을 확인해 다시 말해 주세요. 새로 만들려면 "새 재료로" 넣어 말해 주세요. 예: 간장 새 재료로 상시 재고에 넣어 줘',
    ],
    [
      "닭다리 칼로리 바꿔 줘",
      note("recipe_not_found", { quote: "닭다리" }),
      '"닭다리" 레시피를 찾지 못했습니다. 레시피 화면에서 이름을 확인해 주세요.',
    ],
    [
      "제육볶음 슬롯 저녁으로",
      note("slot_locked", { quote: "제육볶음" }),
      "레시피의 끼니(슬롯)는 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요.",
    ],
    [
      "목살 100 g당 단백질 바꿔 줘",
      note("ingredient_nutrition_locked", { quote: "목살" }),
      "재료의 영양 값은 고칠 수 없습니다. 공공 자료에서 온 고정 값입니다.",
    ],
    [
      "싫어하는 재료에 버섯 추가해 줘 (500자 넘음)",
      note("invalid_input", {
        fieldErrors: [{ field: "text", code: "too_long" }],
      }),
      "500자까지 입력할 수 있습니다.",
    ],
  ])("%s", async (sentence, reason, text) => {
    fake.proposal = proposalOf([], [reason]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await openSheet();
    await sendText(sentence);

    const notes = await screen.findAllByTestId("assistant-note");
    expect(within(notes[0] as never).getByText(text)).toBeOnTheScreen();
    expect(screen.queryByTestId("assistant-apply-bar")).toBeNull();
  });
});

describe("18.1 줄 모양", () => {
  async function showLines(lines: AssistantProposalLine[]) {
    fake.proposal = proposalOf(lines);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await openSheet();
    await sendText("설정 바꿔 줘");
    await screen.findAllByTestId("assistant-line");
    return lineTexts();
  }

  it("치팅밀, 탄수화물 참고값, 상시 재고 추가·해제, 쿠팡 검색어", async () => {
    const texts = await showLines([
      settingsLine(
        "cheat",
        {
          type: "save_settings",
          dailyKcal: 1800,
          dailyProteinG: 165,
          cheatWeekday: "sat",
          cheatSlot: "dinner",
        },
        [
          { field: "cheatWeekday", before: "sun", after: "sat" },
          { field: "cheatSlot", before: "lunch", after: "dinner" },
        ],
      ),
      settingsLine(
        "carb",
        { type: "save_carb_fat_standard", dailyCarbG: 120, dailyFatG: 50 },
        [{ field: "dailyCarbG", before: 150, after: 120 }],
      ),
      settingsLine(
        "staple",
        { type: "set_staple", ingredientId: 3, isStaple: true },
        [{ field: "isStaple", before: false, after: true }],
      ),
      settingsLine(
        "staple-off",
        { type: "set_staple", ingredientId: 2, isStaple: false },
        [{ field: "isStaple", before: true, after: false }],
      ),
      settingsLine(
        "query",
        {
          type: "set_ingredient_query",
          ingredientId: 3,
          coupangQuery: "돼지 앞다리살",
        },
        [
          {
            field: "coupangQuery",
            before: "돼지 목살 구이용",
            after: "돼지 앞다리살",
          },
        ],
      ),
    ]);

    await waitFor(() =>
      expect(screen.getByText("상시 재고에 목살 추가")).toBeOnTheScreen(),
    );
    expect(texts[0]).toEqual(["치팅밀", "일요일 점심 → 토요일 저녁"]);
    expect(texts[1]).toEqual(["탄수화물 참고값", "150 → 120 g"]);
    expect(
      screen.getByText("장보기에서 수량 대신 재고 확인으로 나옵니다."),
    ).toBeOnTheScreen();
    expect(screen.getByText("상시 재고에서 등심 해제")).toBeOnTheScreen();
    expect(
      screen.getByText("장보기에서 다시 수량으로 나옵니다."),
    ).toBeOnTheScreen();
    expect(screen.getByText("목살 쿠팡 검색어")).toBeOnTheScreen();
    expect(
      screen.getByText("돼지 목살 구이용 → 돼지 앞다리살"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다.",
      ),
    ).toBeOnTheScreen();
  });

  it("싫어하는 재료: 지금·바꾼 뒤 전문, 비우면 (비움)", async () => {
    const before =
      "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)";
    await showLines([
      settingsLine(
        "disliked",
        { type: "save_disliked_ingredients", text: `${before} 버섯.` },
        [
          {
            field: "dislikedIngredients",
            before,
            after: `${before} 버섯.`,
          },
        ],
      ),
      settingsLine(
        "disliked-clear",
        { type: "save_disliked_ingredients", text: "" },
        [{ field: "dislikedIngredients", before, after: "" }],
      ),
    ]);

    expect(screen.getAllByText("싫어하는 재료")).toHaveLength(2);
    expect(screen.getAllByText("지금")).toHaveLength(2);
    expect(screen.getAllByText("바꾼 뒤")).toHaveLength(2);
    expect(screen.getByText(`${before} 버섯.`)).toBeOnTheScreen();
    expect(screen.getByText("(비움)")).toBeOnTheScreen();
  });

  it("평가 요청 알림: 시각과 끄기", async () => {
    const texts = await showLines([
      settingsLine(
        "lunch",
        {
          type: "save_rating_reminders",
          ratingReminders: {
            lunch: { enabled: true, time: "13:00" },
            dinner: { enabled: true, time: "21:00" },
          },
        },
        [{ field: "lunch.time", before: "14:00", after: "13:00" }],
      ),
      settingsLine(
        "dinner",
        {
          type: "save_rating_reminders",
          ratingReminders: {
            lunch: { enabled: true, time: "14:00" },
            dinner: { enabled: false, time: "21:00" },
          },
        },
        [{ field: "dinner.enabled", before: true, after: false }],
      ),
    ]);

    expect(texts[0]).toEqual(["점심 평가 요청 시각", "오후 2:00 → 오후 1:00"]);
    expect(texts[1]).toEqual([
      "저녁 평가 요청",
      "켜짐 → 꺼짐",
      "시각은 그대로 남습니다. 다시 켜면 그 시각에 알립니다.",
    ]);
  });
});
