import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import type { IngredientChatAction } from "../../../domain/assistant-ingredient-action.ts";
import type { FieldChange } from "../../../domain/assistant-settings-action.ts";
import { exampleIngredients } from "../recipes/testing/recipe-fixtures";
import { exampleStapleRows } from "../settings/testing/settings-fixtures";
import {
  createFakeServer,
  type FakeServer,
  installFakeServer,
} from "../testing/fake-server";
import { writeAssistantDraft } from "./assistant-draft";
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

const WEEK = "2026-12-07";
const SENTENCE = "간장 상시 재고에 넣어 줘";
const SETTINGS_FOOTER =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 하루 상태는 바뀐 기준으로 바로 다시 판정됩니다.";
const AFTER_DETAIL =
  "만든 뒤 카테고리는 바꿀 수 없습니다. 단위는 설정 > 재료 관리에서 바꿀 수 있습니다.";
const NO_NUTRITION_DETAIL =
  "영양 값 없이 만들어져 재료로 계산에서 빠집니다. 영양 값을 넣으려면 이 줄을 빼고 레시피 폼에서 새 재료로 만들어 주세요.";
const LOCKED =
  "새 재료 줄을 빼 두어 이 줄도 함께 뺐습니다. 다시 넣으려면 새 재료 줄을 다시 넣어 주세요.";
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 서버(B3-64, api-v3 14.3)가 주는 줄 모양 */
function chatLine(
  id: string,
  action: IngredientChatAction,
  fields: FieldChange[],
  dependsOnLineId?: string,
): AssistantProposalLine {
  return {
    id,
    notices: [],
    ...(dependsOnLineId === undefined ? {} : { dependsOnLineId }),
    preview: {
      action,
      outcome: { ok: true },
      change: [],
      basis: { before: `${id}-before`, after: `${id}-after` },
      fields,
    },
  } as unknown as AssistantProposalLine;
}

function createLine(id: string, name: string, unit: "ml" | null) {
  return chatLine(
    id,
    { type: "create_ingredient", name, category: "veg_seasoning", unit },
    [{ field: "name", before: null, after: name }],
  );
}

function stapleLine(id: string, name: string, dependsOn: string) {
  return chatLine(
    id,
    { type: "set_new_ingredient_staple", ingredientName: name, isStaple: true },
    [{ field: "isStaple", before: false, after: true }],
    dependsOn,
  );
}

/** "간장 상시 재고에 넣어 줘" (간장 없음): 새 재료 → 기대는 상시 재고 줄 */
const SOY_LINES = [
  createLine("line-1", "간장", null),
  stapleLine("line-2", "간장", "line-1"),
];

let server: FakeServer;
let fake: AssistantFake;

beforeEach(() => {
  writeAssistantDraft("");
  resetSecureStore();
  server = createFakeServer("2026-12-06");
  server.weeks[WEEK] = { status: "draft" };
  server.ingredients = exampleIngredients();
  server.stapleRows = exampleStapleRows();
  installFakeServer(server);
  fake = createAssistantFake();
  installAssistantFake(fake, server);
});

const lineAt = (index: number) => {
  const row = screen.getAllByTestId("assistant-line")[index];
  if (row === undefined) throw new Error(`줄 ${index}이 없습니다`);
  return row;
};

async function showProposal() {
  await openUnlockedApp(WEEK, "2026-12-09", "/settings");
  await openSheet();
  await sendText(SENTENCE);
  await screen.findByText("새 재료 만들기: 간장");
}

const soyRow = () => server.stapleRows.find((row) => row.name === "간장");

describe("F3-60 1번 새 재료 줄 (design-v3 57.1)", () => {
  it("분량 없음 새 재료 줄과 바로 뒤 상시 재고 줄, 설정 꼬리말", async () => {
    fake.proposal = proposalOf(SOY_LINES);
    await showProposal();

    const created = lineAt(0);
    const staple = lineAt(1);
    expect(
      within(created).getByText("채소·양념 · 분량 없음"),
    ).toBeOnTheScreen();
    expect(within(created).getByText(AFTER_DETAIL)).toBeOnTheScreen();
    expect(within(created).queryByText(NO_NUTRITION_DETAIL)).toBeNull();
    expect(
      within(created).getByRole("checkbox", {
        name: "새 재료 만들기: 간장, 적용에 넣기",
      }),
    ).toBeChecked();
    expect(within(staple).getByText("상시 재고에 간장 추가")).toBeOnTheScreen();
    expect(screen.getByText(SETTINGS_FOOTER)).toBeOnTheScreen();
  });

  it("단위를 말했으면 `단위 ml`과 영양 값 없음 안내", async () => {
    fake.proposal = proposalOf([
      createLine("line-1", "간장", "ml"),
      stapleLine("line-2", "간장", "line-1"),
    ]);
    await showProposal();

    const created = lineAt(0);
    expect(within(created).getByText("채소·양념 · 단위 ml")).toBeOnTheScreen();
    expect(within(created).getByText(NO_NUTRITION_DETAIL)).toBeOnTheScreen();
    expect(within(created).getByText(AFTER_DETAIL)).toBeOnTheScreen();
  });

  it("새 재료 줄만 있으면 설정 꼬리말이 없다 (57.4)", async () => {
    fake.proposal = proposalOf([createLine("line-1", "간장", null)]);
    await showProposal();

    expect(screen.queryByText(SETTINGS_FOOTER)).toBeNull();
  });

  it("적용하면 두 줄을 순서대로 보내고, 설정 탭 상시 재고에 간장이 보인다", async () => {
    fake.proposal = proposalOf(SOY_LINES);
    await showProposal();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (2)" }));

    await waitFor(() =>
      expect(screen.queryByTestId("assistant-sheet")).toBeNull(),
    );
    expect(
      fake.applyBodies[0]?.lines.map((applyLine) => applyLine.action),
    ).toEqual([SOY_LINES[0]?.preview.action, SOY_LINES[1]?.preview.action]);
    expect(
      await screen.findByText("적용했습니다. 2줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    expect(
      await screen.findByRole("button", { name: "간장 상시 재고 해제" }),
    ).toBeOnTheScreen();
  });

  it("새 재료 줄을 빼면 상시 재고 줄도 함께 빠지고(57.2) 적용할 줄이 없어 아무것도 생기지 않는다", async () => {
    fake.proposal = proposalOf(SOY_LINES);
    await showProposal();
    await fireEvent.press(within(lineAt(0)).getByRole("checkbox"));

    const staple = lineAt(1);
    expect(within(staple).getByRole("checkbox")).not.toBeChecked();
    expect(within(staple).getByRole("checkbox")).toBeDisabled();
    expect(within(staple).getByText(LOCKED)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "적용 (0)" })).toBeDisabled();
    expect(soyRow()).toBeUndefined();

    // 새 재료 줄을 다시 넣으면 누를 수 있게 되지만 저절로 다시 체크되지는 않는다
    await fireEvent.press(within(lineAt(0)).getByRole("checkbox"));
    expect(within(lineAt(1)).getByRole("checkbox")).toBeEnabled();
    expect(within(lineAt(1)).getByRole("checkbox")).not.toBeChecked();
    expect(screen.queryByText(LOCKED)).toBeNull();
  });

  it("상시 재고 줄만 빼면 재료만 만들어지고 상시 재고에는 없다", async () => {
    fake.proposal = proposalOf(SOY_LINES);
    await showProposal();
    await fireEvent.press(within(lineAt(1)).getByRole("checkbox"));
    expect(within(lineAt(1)).queryByText(LOCKED)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (1)" }));

    expect(
      await screen.findByText("적용했습니다. 1줄이 바뀌었습니다."),
    ).toBeOnTheScreen();
    expect(
      fake.applyBodies[0]?.lines.map((applyLine) => applyLine.action.type),
    ).toEqual(["create_ingredient"]);
    expect(soyRow()?.isStaple).toBe(false);
    expect(
      screen.queryByRole("button", { name: "간장 상시 재고 해제" }),
    ).toBeNull();
  });
});

describe("F3-60 2번 적용 실패 (57.4)", () => {
  it.each([
    ["서버 오류", { status: 500 as const }],
    ["네트워크", { network: true as const }],
  ])(
    "%s: 저장 실패 안내, 시트 그대로, 반쯤 만들어진 재료가 없다",
    async (_label, result) => {
      fake.proposal = proposalOf(SOY_LINES);
      fake.applyResult = result;
      await showProposal();
      await fireEvent.press(screen.getByRole("button", { name: "적용 (2)" }));

      expect(await screen.findByText(SAVE_FAILED)).toBeOnTheScreen();
      expect(screen.getByTestId("assistant-sheet")).toBeOnTheScreen();
      expect(soyRow()).toBeUndefined();
    },
  );

  it("미리 본 뒤 같은 이름 재료가 생겨 거절되면 앞자리가 새 재료 줄이다 (57.4)", async () => {
    fake.proposal = proposalOf(SOY_LINES);
    fake.applyResult = {
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    };
    await showProposal();
    await fireEvent.press(screen.getByRole("button", { name: "적용 (2)" }));

    expect(
      await within(lineAt(0)).findByText(
        "새 재료 만들기: 간장: 목록을 만든 뒤 식단이 바뀌어 적용하지 않았습니다. 다시 말해 주세요.",
      ),
    ).toBeOnTheScreen();
    expect(soyRow()).toBeUndefined();
  });
});

describe("F3-60 사유 (57.3)", () => {
  it.each([
    [
      "같은 이름 재료가 이미 있음",
      note("ingredient_exists", { quote: "간장" }),
      '"간장" 재료가 이미 있어 새로 만들지 않았습니다. 단위는 설정 > 재료 관리에서 바꿀 수 있습니다. 이 재료로 할 일을 말해 주세요. 예: 간장 상시 재고에 넣어 줘',
    ],
    [
      "같은 이름 재료, quote 없음",
      note("ingredient_exists"),
      "같은 이름의 재료가 이미 있어 새로 만들지 않았습니다. 단위는 설정 > 재료 관리에서 바꿀 수 있습니다. 이 재료로 할 일을 말해 주세요. 예: 간장 상시 재고에 넣어 줘",
    ],
    [
      "쓸 수 없는 단위",
      note("unsupported_unit", {
        quote: "간장",
        currentValues: [{ field: "unit", value: "큰술" }],
      }),
      '"간장"의 단위로 "큰술"은 쓸 수 없습니다. g·ml·개·모·봉·스쿱·쪽 가운데 하나로 말하거나, 단위 없이 말하면 분량 없음으로 만듭니다.',
    ],
    [
      "쓸 수 없는 단위, quote 없음",
      note("unsupported_unit"),
      "말한 단위는 쓸 수 없습니다. g·ml·개·모·봉·스쿱·쪽 가운데 하나로 말하거나, 단위 없이 말하면 분량 없음으로 만듭니다.",
    ],
    [
      "재료 이름이 너무 긺",
      note("invalid_input", {
        quote: "아주 긴 이름",
        actionType: "new_ingredient",
        fieldErrors: [{ field: "name", code: "too_long" }],
      }),
      "재료 이름은 40자까지 넣을 수 있습니다.",
    ],
    [
      "재료 이름이 비었음",
      note("invalid_input", {
        actionType: "new_ingredient",
        fieldErrors: [{ field: "name", code: "required" }],
      }),
      "재료 이름을 넣어 주세요.",
    ],
  ])("%s", async (_label, reason, text) => {
    fake.proposal = proposalOf([], [reason]);
    await openUnlockedApp(WEEK, "2026-12-09", "/settings");
    await openSheet();
    await sendText(SENTENCE);

    expect(await screen.findByText(text)).toBeOnTheScreen();
  });
});
