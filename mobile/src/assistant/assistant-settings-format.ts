/**
 * 설정·레시피 줄의 제목과 자세한 줄 (docs/design-v2.md 18.1 표, api-v2 10.12).
 * 서버가 미리 본 "지금 값 → 새 값"(`preview.fields`)을 글로 옮길 뿐 값을 다시 계산하지 않는다.
 * 레시피·재료 이름은 줄에 id만 오므로 앱이 이미 읽은 목록에서 찾는다 (없으면 "레시피"·"재료").
 */
import type { AssistantProposalLine } from "../../../domain/assistant-action.ts";
import type { IngredientChatAction } from "../../../domain/assistant-ingredient-action.ts";
import type {
  FieldChange,
  SettingsAction,
} from "../../../domain/assistant-settings-action.ts";
import type { MainProtein, Slot } from "../../../domain/recipe.ts";
import type { Weekday } from "../../../domain/settings.ts";
import { formatNumber, SLOT_LABELS, WEEKDAY_SHORT } from "../plan/plan-format";
import { MAIN_PROTEIN_LABELS } from "../recipes/recipe-format";
import { formatReminderTime } from "../settings/reminder-time";
import { CATEGORY_LABELS, NO_AMOUNT } from "../shopping/shopping-format";
import {
  CARB_FAT_LINE_TITLES,
  INGREDIENT_QUERY_DETAIL,
  NEW_INGREDIENT_AFTER,
  NEW_INGREDIENT_NO_NUTRITION,
  newIngredientTitle,
  RECIPE_ACTIVE_DETAIL,
  RECIPE_INACTIVE_DETAIL,
  REMINDER_OFF_DETAIL,
  STAPLE_ADD_DETAIL,
  STAPLE_REMOVE_DETAIL,
  VALUE_EMPTY,
  VALUE_NONE,
} from "./assistant-messages";

/** 이름 찾기 (앱이 읽어 둔 레시피 목록·재료 목록) */
export type EntityNames = {
  recipeName: (id: number) => string | null;
  ingredientName: (id: number) => string | null;
};

export type SettingsLineContent = {
  title: string;
  details: string[];
  /** 싫어하는 재료 문장처럼 긴 값: 지금 문장과 바꾼 뒤 문장 전문 (18.1) */
  longText: { before: string; after: string } | null;
};

type Value = FieldChange["before"];

const SETTINGS_TYPES = new Set<string>([
  "save_settings",
  "save_carb_fat_standard",
  "save_disliked_ingredients",
  "set_staple",
  "save_rating_reminders",
  // 새 재료의 상시 재고 줄 (design-v3 57.4: 새 재료 만들기 줄만이면 꼬리말 없음, 상시 재고 줄이 함께 있으면 붙는다)
  "set_new_ingredient_staple",
]);

/** 설정 탭의 값을 바꾸는 줄인가 (줄 묶음 꼬리말, 18.1) */
export function isSettingsLine(line: AssistantProposalLine): boolean {
  return SETTINGS_TYPES.has(line.preview.action.type);
}

function fieldOf(line: AssistantProposalLine, name: string) {
  return (line.preview.fields ?? []).find((field) => field.field === name);
}

function amount(value: Value): string {
  return typeof value === "number" ? formatNumber(value) : VALUE_NONE;
}

/** `1,800 → 2,000 kcal`: 단위는 뒤에 한 번 (값이 없으면 `값 없음`) */
function numberChange(change: FieldChange, unit: string): string {
  const after =
    typeof change.after === "number"
      ? `${formatNumber(change.after)} ${unit}`
      : VALUE_NONE;
  return `${amount(change.before)} → ${after}`;
}

function cheatLabel(weekday: Value, slot: Value): string {
  return `${WEEKDAY_SHORT[weekday as Weekday]}요일 ${SLOT_LABELS[slot as Slot]}`;
}

function onOff(value: Value): string {
  return value === true ? "켜짐" : "꺼짐";
}

function single(title: string, details: string[]): SettingsLineContent {
  return { title, details, longText: null };
}

/** 여러 항목이 한 줄에 바뀌면 제목은 이어 쓰고 자세한 줄은 항목 이름을 앞에 붙여 한 줄씩 */
function joined(
  parts: { title: string; details: string[] }[],
): SettingsLineContent {
  const [first] = parts;
  if (parts.length === 1 && first !== undefined) {
    return single(first.title, first.details);
  }
  return single(
    parts.map((part) => part.title).join(", "),
    parts.flatMap((part) =>
      part.details.map((detail, index) =>
        index === 0 ? `${part.title}: ${detail}` : detail,
      ),
    ),
  );
}

function settingsContent(
  action: Extract<SettingsAction, { type: "save_settings" }>,
  line: AssistantProposalLine,
): SettingsLineContent {
  const parts: { title: string; details: string[] }[] = [];
  const kcal = fieldOf(line, "dailyKcal");
  if (kcal !== undefined) {
    parts.push({
      title: "하루 칼로리 기준",
      details: [numberChange(kcal, "kcal")],
    });
  }
  const protein = fieldOf(line, "dailyProteinG");
  if (protein !== undefined) {
    parts.push({
      title: "하루 단백질 기준",
      details: [numberChange(protein, "g")],
    });
  }
  const weekday = fieldOf(line, "cheatWeekday");
  const slot = fieldOf(line, "cheatSlot");
  if (weekday !== undefined || slot !== undefined) {
    const before = cheatLabel(
      weekday?.before ?? action.cheatWeekday,
      slot?.before ?? action.cheatSlot,
    );
    const after = cheatLabel(action.cheatWeekday, action.cheatSlot);
    parts.push({ title: "치팅밀", details: [`${before} → ${after}`] });
  }
  return joined(parts);
}

function carbFatContent(line: AssistantProposalLine): SettingsLineContent {
  return joined(
    (["dailyCarbG", "dailyFatG"] as const).flatMap((name) => {
      const change = fieldOf(line, name);
      return change === undefined
        ? []
        : [
            {
              title: CARB_FAT_LINE_TITLES[name],
              details: [numberChange(change, "g")],
            },
          ];
    }),
  );
}

function remindersContent(line: AssistantProposalLine): SettingsLineContent {
  return joined(
    (["lunch", "dinner"] as const).flatMap((slot) => {
      const label = SLOT_LABELS[slot];
      const enabled = fieldOf(line, `${slot}.enabled`);
      const time = fieldOf(line, `${slot}.time`);
      return [
        ...(enabled === undefined
          ? []
          : [
              {
                title: `${label} 평가 요청`,
                details: [
                  `${onOff(enabled.before)} → ${onOff(enabled.after)}`,
                  ...(enabled.after === false ? [REMINDER_OFF_DETAIL] : []),
                ],
              },
            ]),
        ...(time === undefined
          ? []
          : [
              {
                title: `${label} 평가 요청 시각`,
                details: [
                  `${formatReminderTime(String(time.before))} → ${formatReminderTime(String(time.after))}`,
                ],
              },
            ]),
      ];
    }),
  );
}

const RECIPE_FIELDS: {
  field: string;
  label: string;
  show: (value: Value) => string;
}[] = [
  { field: "name", label: "이름", show: (value) => String(value ?? "") },
  {
    field: "mainProtein",
    label: "주 단백질",
    show: (value) =>
      value === null ? VALUE_NONE : MAIN_PROTEIN_LABELS[value as MainProtein],
  },
  {
    field: "kcal",
    label: "칼로리",
    show: (value) => (typeof value === "number" ? formatNumber(value) : ""),
  },
  {
    field: "proteinG",
    label: "단백질",
    show: (value) => (typeof value === "number" ? formatNumber(value) : ""),
  },
  {
    field: "carbG",
    label: "탄수화물",
    show: (value) =>
      typeof value === "number" ? formatNumber(value) : VALUE_NONE,
  },
  {
    field: "fatG",
    label: "지방",
    show: (value) =>
      typeof value === "number" ? formatNumber(value) : VALUE_NONE,
  },
];

const RECIPE_UNITS: Record<string, string> = {
  kcal: " kcal",
  proteinG: " g",
  carbG: " g",
  fatG: " g",
};

function recipeContent(
  action: Extract<SettingsAction, { type: "update_recipe" }>,
  line: AssistantProposalLine,
): SettingsLineContent {
  const renamed = fieldOf(line, "name");
  const title = String(renamed?.before ?? action.input.name);
  const details = RECIPE_FIELDS.flatMap(({ field, label, show }) => {
    const change = fieldOf(line, field);
    if (change === undefined) return [];
    const unit =
      typeof change.after === "number" ? (RECIPE_UNITS[field] ?? "") : "";
    return [`${label} ${show(change.before)} → ${show(change.after)}${unit}`];
  });
  return single(title, details);
}

function stapleContent(name: string, isStaple: boolean): SettingsLineContent {
  return isStaple
    ? single(`상시 재고에 ${name} 추가`, [STAPLE_ADD_DETAIL])
    : single(`상시 재고에서 ${name} 해제`, [STAPLE_REMOVE_DETAIL]);
}

function queryContent(
  name: string,
  line: AssistantProposalLine,
  query: string,
): SettingsLineContent {
  const change = fieldOf(line, "coupangQuery");
  return single(`${name} 쿠팡 검색어`, [
    `${String(change?.before ?? "")} → ${String(change?.after ?? query)}`,
    INGREDIENT_QUERY_DETAIL,
  ]);
}

/**
 * 새 재료 만들기 줄 (design-v3 57.1): `채소·양념 · 단위 ml` / `채소·양념 · 분량 없음`, 단위가 있으면 영양 값 없음 안내,
 * 늘 만든 뒤 바꿀 수 있는 것
 */
function newIngredientContent(
  action: Extract<IngredientChatAction, { type: "create_ingredient" }>,
): SettingsLineContent {
  const category = CATEGORY_LABELS[action.category];
  return single(newIngredientTitle(action.name), [
    action.unit === null
      ? `${category} · ${NO_AMOUNT}`
      : `${category} · 단위 ${action.unit}`,
    ...(action.unit === null ? [] : [NEW_INGREDIENT_NO_NUTRITION]),
    NEW_INGREDIENT_AFTER,
  ]);
}

/**
 * 설정·레시피 줄 하나 (18.1, 새 재료 줄은 design-v3 57.1). names는 레시피·재료 이름을 찾는 곳.
 */
export function settingsLineContent(
  line: AssistantProposalLine,
  names: EntityNames,
): SettingsLineContent {
  const action = line.preview.action as SettingsAction | IngredientChatAction;
  switch (action.type) {
    case "save_settings":
      return settingsContent(action, line);
    case "save_carb_fat_standard":
      return carbFatContent(line);
    case "save_disliked_ingredients": {
      const change = fieldOf(line, "dislikedIngredients");
      const after = String(change?.after ?? action.text);
      return {
        title: "싫어하는 재료",
        details: [],
        longText: {
          before: String(change?.before ?? ""),
          after: after.trim() === "" ? VALUE_EMPTY : after,
        },
      };
    }
    case "set_staple":
      return stapleContent(
        names.ingredientName(action.ingredientId) ?? "재료",
        action.isStaple,
      );
    case "set_ingredient_query":
      return queryContent(
        names.ingredientName(action.ingredientId) ?? "재료",
        line,
        action.coupangQuery,
      );
    // 새 재료와 그 재료에 기대는 줄 (design-v3 57.1): 기대는 줄은 기존 상시 재고·검색어 줄과 같은 글, 이름은 줄에 온다
    case "create_ingredient":
      return newIngredientContent(action);
    case "set_new_ingredient_staple":
      return stapleContent(action.ingredientName, action.isStaple);
    case "set_new_ingredient_query":
      return queryContent(action.ingredientName, line, action.coupangQuery);
    case "update_recipe":
      return recipeContent(action, line);
    case "set_recipe_active": {
      const name = names.recipeName(action.recipeId) ?? "레시피";
      return action.isActive
        ? single(`${name} 다시 활성화`, [RECIPE_ACTIVE_DETAIL])
        : single(`${name} 비활성화`, [RECIPE_INACTIVE_DETAIL]);
    }
    case "save_rating_reminders":
      return remindersContent(line);
  }
}
