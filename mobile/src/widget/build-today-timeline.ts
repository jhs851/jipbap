/**
 * "오늘 식단" 위젯의 타임라인을 만든다 (docs/design-v2.md 10.2~10.7, 10.11의 구성, stack-v2 F.3).
 *
 * 위젯은 서버를 부르지 못하므로 앱이 읽어 둔 주 식단으로 "언제부터 무엇을 보일지"를 미리 넘긴다.
 * - 오늘부터 앱이 아는 마지막 날까지 날마다 00:00, 점심이 지난 시각, 간식이 지난 시각(17:00), 저녁이 지난 시각에 한 칸씩.
 *   그래서 앱을 열지 않아도 다음 끼니가 바뀌고(F2-16 4번) 자정에 다음 날로 넘어간다(F2-16 2·5번).
 * - 아는 마지막 날 다음 자정부터는 "받지 못함"이다 (10.4).
 * - 시각은 한국 시간이다. 폰의 시간대와 상관없이 한국 시각의 순간으로 바꾼다 (10.2 "오늘은 한국 날짜").
 *
 * 합계·판정은 서버 값을 그대로 쓰고 다시 계산하지 않는다. 글자 모양만 여기서 고른다.
 */
import { addDays } from "../../../domain/date.ts";
import type {
  DayView,
  MealView,
  WeekPlanView,
} from "../../../domain/week-plan-view.ts";
import type { MealDoneTimes } from "../meal-times/meal-done-times";
import { LEFTOVER_SLOT_SUFFIX } from "../plan/leftover-messages";
import {
  formatDayForReader,
  formatDayShort,
  formatNumber,
  forReader,
  SLOT_LABELS,
} from "../plan/plan-format";
import { mealTime } from "../theme/tokens";
import { kstInstant } from "../time/kst-instant";
import type {
  TodayWidgetContent,
  TodayWidgetProps,
  WidgetMeal,
  WidgetPalette,
} from "./today-widget-props";

export type TodayTimelineEntry = { date: Date; props: TodayWidgetProps };

export type BuildTodayTimelineInput = {
  /** 지금 순간 */
  now: Date;
  /** 서버의 오늘 (한국 날짜) */
  today: string;
  /** 앱이 읽어 둔 주 식단. 오늘이 속한 주는 꼭 있다. 다음 주 등은 읽었으면 넣는다 */
  weeks: readonly WeekPlanView[];
  mealDoneTimes: MealDoneTimes;
  palette: { light: WidgetPalette; dark: WidgetPalette };
  link: string;
};

const FIXED_NAMES: Record<Exclude<MealView["kind"], "recipe">, string> = {
  cheat: "치팅밀",
  eat_out: "외식",
  skip: "스킵",
};

function mealName(meal: MealView): { name: string; fixed: boolean } {
  return meal.kind === "recipe"
    ? { name: meal.recipe.name, fixed: false }
    : { name: FIXED_NAMES[meal.kind], fixed: true };
}

/** 그림 이름 (design-v3 39.5). 그림이 있는 값은 앱 그림(recipe-icon.tsx)과 같은 여섯 */
const ICON_PROTEINS = new Set(["beef", "pork", "chicken", "seafood", "tofu"]);

/** 그림이 없는 칸(외식·스킵·치팅, 모르는 값)은 빈 글자: 위젯에 넘기는 값에는 null을 쓰지 않는다 (공유 저장소가 받지 못함) */
function iconOf(meal: MealView): string {
  if (meal.kind !== "recipe") return "";
  const protein = meal.recipe.mainProtein;
  if (protein === null) return "recipe-snack";
  return protein !== undefined && ICON_PROTEINS.has(protein)
    ? `recipe-${protein}`
    : "";
}

/** 홈 중간 끼니 이름 줄 (design-v3 38.6): 남은 끼니 칸이면 `저녁 · 남은 끼니` */
function mediumLabelOf(meal: MealView): string {
  const label = SLOT_LABELS[meal.slot];
  return meal.kind === "recipe" && meal.leftover?.role === "leftover"
    ? `${label} · ${LEFTOVER_SLOT_SUFFIX}`
    : label;
}

/** 그 날 칸을 찾는다. 앱이 그 날의 주를 읽지 않았으면 undefined, 읽었는데 식단이 없으면 null */
function findDay(
  weeks: readonly WeekPlanView[],
  date: string,
): DayView | null | undefined {
  for (const week of weeks) {
    if (date < week.weekStart || date > addDays(week.weekStart, 6)) continue;
    if (week.plan === null) return null;
    return week.plan.days.find((day) => day.date === date) ?? null;
  }
  return undefined;
}

/** 하루 안의 네 구간: 다음 끼니가 점심, 간식, 저녁, 내일 점심 */
type Segment = 0 | 1 | 2 | 3;

function segmentStarts(date: string, times: MealDoneTimes): Date[] {
  return [
    kstInstant(date, "00:00"),
    kstInstant(date, times.lunch),
    kstInstant(date, mealTime.snackDone),
    kstInstant(date, times.dinner),
  ];
}

/** 잠금 한 줄의 다음 끼니 (10.2 표). 10.11부터 다음 끼니는 잠금 한 줄에만 쓴다 */
function inlineOf(
  day: DayView,
  segment: Segment,
  tomorrow: DayView | null | undefined,
): string {
  if (segment < 3) {
    const meal = day.meals[segment];
    return `${SLOT_LABELS[meal.slot]} · ${mealName(meal).name}`;
  }
  if (tomorrow === undefined) return "오늘 끼니 끝";
  if (tomorrow === null) return "내일 식단 없음";
  return `내일 점심 · ${mealName(tomorrow.meals[0]).name}`;
}

type Shared = Pick<TodayWidgetProps, "palette" | "link">;

function planProps(
  shared: Shared,
  day: DayView,
  segment: Segment,
  tomorrow: DayView | null | undefined,
): TodayWidgetProps {
  const { verdict } = day;
  const kcal = formatNumber(verdict.kcal);
  const protein = `단백질 ${formatNumber(verdict.proteinG)} g`;
  const meals: WidgetMeal[] = day.meals.map((meal) => ({
    label: SLOT_LABELS[meal.slot],
    ...mealName(meal),
    mediumLabel: mediumLabelOf(meal),
    icon: iconOf(meal),
  }));
  const readDate = formatDayForReader(day.date);
  const mealsReader = meals
    .map((meal) => `${meal.label} ${meal.name}`)
    .join(", ");
  // 홈 중간은 남은 끼니를 읽는다: "저녁 남은 끼니 두부 김치찌개 + 밥" (38.6)
  const mediumMealsReader = meals
    .map(
      (meal) =>
        `${(meal.mediumLabel ?? meal.label).replace(" · ", " ")} ${meal.name}`,
    )
    .join(", ");
  const content: TodayWidgetContent = {
    kind: "plan",
    date: formatDayShort(day.date),
    kcal,
    protein,
    meals,
  };
  return {
    ...shared,
    content,
    inline: inlineOf(day, segment, tomorrow),
    // VoiceOver 이름 (10.11): 상태 없이 날짜·합계·세 끼. 잘린 이름도 전체를 읽는다
    reader: {
      medium: forReader(
        `${readDate}, ${kcal} kcal, ${protein}, ${mediumMealsReader}`,
      ),
      small: forReader(`${readDate}, ${kcal} kcal, ${mealsReader}`),
      rectangular: forReader(mealsReader),
    },
  };
}

function emptyProps(
  shared: Shared,
  kind: "noPlan" | "unknown",
): TodayWidgetProps {
  const home =
    kind === "noPlan"
      ? { title: "오늘 식단이 없습니다", detail: "눌러서 식단 짜기" }
      : { title: "오늘 식단을 아직 받지 못했습니다", detail: "눌러서 앱 열기" };
  const rectangular =
    kind === "noPlan"
      ? home
      : { title: "오늘 식단을 받지 못했습니다", detail: "앱을 열어 주세요" };
  const join = (lines: { title: string; detail: string }) =>
    `${lines.title}, ${lines.detail}`;
  return {
    ...shared,
    content: { kind, home, rectangular },
    inline: kind === "noPlan" ? "오늘 식단 없음" : "집밥 앱을 열어 주세요",
    reader: {
      medium: join(home),
      small: join(home),
      rectangular: join(rectangular),
    },
  };
}

export function buildTodayTimeline({
  now,
  today,
  weeks,
  mealDoneTimes,
  palette,
  link,
}: BuildTodayTimelineInput): TodayTimelineEntry[] {
  const shared: Shared = { palette, link };
  const entries: TodayTimelineEntry[] = [];
  let date = today;
  let day = findDay(weeks, date);
  while (day !== undefined) {
    const tomorrow = findDay(weeks, addDays(date, 1));
    if (day === null) {
      entries.push({
        date: kstInstant(date, "00:00"),
        props: emptyProps(shared, "noPlan"),
      });
    } else {
      const starts = segmentStarts(date, mealDoneTimes);
      for (const segment of [0, 1, 2, 3] as const) {
        entries.push({
          date: starts[segment],
          props: planProps(shared, day, segment, tomorrow),
        });
      }
    }
    date = addDays(date, 1);
    day = tomorrow;
  }
  entries.push({
    date: kstInstant(date, "00:00"),
    props: emptyProps(shared, "unknown"),
  });

  // 지난 칸은 버리고, 지금 보일 칸은 지금 순간부터 보이게 한다
  // (폰 시계가 서버의 오늘보다 늦지 않으면 늘 찾는다. 늦으면 오늘의 첫 칸을 지금부터 보인다)
  const currentIndex = Math.max(
    entries.findLastIndex((entry) => entry.date <= now),
    0,
  );
  return [
    { date: now, props: entries[currentIndex].props },
    ...entries.slice(currentIndex + 1),
  ];
}

/**
 * 로그아웃·로그인 끝남 뒤의 위젯 (F3-01 5번): 앞 사람의 식단 대신 "오늘 식단을 아직 받지 못했습니다 / 눌러서 앱 열기"
 * (10장의 데이터를 받지 못한 칸). 다음 사람이 로그인하면 식단을 읽어 다시 넘긴다.
 */
export function buildSignedOutTimeline({
  now,
  palette,
  link,
}: Pick<
  BuildTodayTimelineInput,
  "now" | "palette" | "link"
>): TodayTimelineEntry[] {
  return [{ date: now, props: emptyProps({ palette, link }, "unknown") }];
}
