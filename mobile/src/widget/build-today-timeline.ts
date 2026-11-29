/**
 * "오늘 식단" 위젯의 타임라인을 만든다 (docs/design-v2.md 10.2~10.7, stack-v2 F.3).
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
import {
  DAY_STATUS_FULL,
  DAY_STATUS_READER,
  DAY_STATUS_SHORT,
  dayStatusColor,
  dayStatusKindOf,
} from "../plan/day-status";
import {
  formatDayForReader,
  formatDayShort,
  formatNumber,
  forReader,
  SLOT_LABELS,
} from "../plan/plan-format";
import { mealTime } from "../theme/tokens";
import type {
  TodayWidgetContent,
  TodayWidgetProps,
  WidgetMeal,
  WidgetNextMeal,
  WidgetPalette,
  WidgetTone,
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

const KST_OFFSET_HOURS = 9;

/** 한국 날짜와 시각("HH:MM")의 순간 */
export function kstInstant(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(
    Date.UTC(year, month - 1, day, hour - KST_OFFSET_HOURS, minute),
  );
}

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

function toneOf(day: DayView): WidgetTone {
  const token = dayStatusColor(dayStatusKindOf(day.verdict));
  if (token === "ok") return "ok";
  return token === "warn" ? "warn" : "muted";
}

/** 판정 제외는 `– 판정 제외`까지만 (10.3: 뒤의 설명은 자리가 없다) */
function statusOf(day: DayView): string {
  const kind = dayStatusKindOf(day.verdict);
  return kind === "excluded" ? "– 판정 제외" : DAY_STATUS_FULL[kind];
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

type NextMealText = { next: WidgetNextMeal; inline: string; reader: string };

function nextMealOf(
  day: DayView,
  segment: Segment,
  tomorrow: DayView | null | undefined,
): NextMealText {
  if (segment < 3) {
    const meal = day.meals[segment];
    const label = SLOT_LABELS[meal.slot];
    const { name, fixed } = mealName(meal);
    return {
      next: { top: `다음 · ${label}`, name, fixed },
      inline: `${label} · ${name}`,
      reader: `다음 ${label}, ${name}`,
    };
  }
  if (tomorrow === undefined) {
    return {
      next: { top: "오늘 끼니 끝", name: null, fixed: false },
      inline: "오늘 끼니 끝",
      reader: "오늘 끼니 끝",
    };
  }
  if (tomorrow === null) {
    return {
      next: { top: "다음 · 내일 점심", name: "식단 없음", fixed: true },
      inline: "내일 식단 없음",
      reader: "다음 내일 점심, 식단 없음",
    };
  }
  const { name, fixed } = mealName(tomorrow.meals[0]);
  return {
    next: { top: "다음 · 내일 점심", name, fixed },
    inline: `내일 점심 · ${name}`,
    reader: `다음 내일 점심, ${name}`,
  };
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
  }));
  const {
    next,
    inline,
    reader: nextReader,
  } = nextMealOf(day, segment, tomorrow);
  const statusReader = DAY_STATUS_READER[dayStatusKindOf(verdict)];
  const head = `${formatDayForReader(day.date)}, ${kcal} kcal, ${protein}, ${statusReader}`;
  const mealReader = (meal: WidgetMeal) => `${meal.label} ${meal.name}`;
  const content: TodayWidgetContent = {
    kind: "plan",
    date: formatDayShort(day.date),
    kcal,
    protein,
    status: statusOf(day),
    statusShort: DAY_STATUS_SHORT[dayStatusKindOf(verdict)],
    tone: toneOf(day),
    meals,
    next,
  };
  return {
    ...shared,
    content,
    inline,
    reader: {
      medium: forReader(`${head}, ${meals.map(mealReader).join(", ")}`),
      small: forReader(`${head}, ${nextReader}`),
      rectangular: forReader(
        `${statusReader}, ${mealReader(meals[0])}, ${mealReader(meals[2])}`,
      ),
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

/** 위젯이 처음(앱이 값을 넘기기 전에) 보일 값 */
export function unknownTodayProps(shared: Shared): TodayWidgetProps {
  return emptyProps(shared, "unknown");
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
