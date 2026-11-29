/**
 * 요일마다 만든 조합을 "이어 붙일 수 있는 것끼리" 연결한다. 식단 생성의 둘째 단계다.
 *
 * - 규칙 2: 이웃한 두 날에 같은 메뉴 이름이 있으면 이어 붙이지 않는다. 앞 주 일요일, 뒤 주 월요일과도 검사한다.
 * - 규칙 5: 한 주 전체에서 규칙 5를 가장 잘 지키는 길만 남긴다.
 *
 * 결과는 "월요일 조합 → 화요일 조합 → … → 일요일 조합"으로 이어지는 길들의 묶음이다.
 * 여기 남은 길은 어느 것을 골라도 규칙 1·2·3·7과 치팅 고정을 지키고, 규칙 5를 지킬 수 있는 만큼 지킨다.
 */
import type { DayOption, Rule5Cost } from "./day-options.ts";
import type { WeekBoundary } from "./plan.ts";

export type WeekGraph = {
  /** 요일별 조합. 0이 월요일이다. */
  days: readonly (readonly DayOption[])[];
  /** 월요일에 고를 수 있는 조합의 번호. */
  starts: readonly number[];
  /** nextOptions[요일][조합 번호] = 다음 날에 이어 붙일 수 있는 조합의 번호들. 일요일은 빈 배열이다. */
  nextOptions: readonly (readonly (readonly number[])[])[];
};

function menuNamesOf(option: DayOption): string[] {
  const names: string[] = [];
  if (option.lunch !== null) names.push(option.lunch.name);
  if (option.dinner !== null) names.push(option.dinner.name);
  return names;
}

function sharesAny(a: readonly string[], b: readonly string[]): boolean {
  return a.some((name) => b.includes(name));
}

/**
 * 앞 주 일요일, 뒤 주 월요일과 메뉴가 겹치는 조합을 월요일과 일요일에서 뺀다.
 * 그대로 둘 날(keptDays)은 빼지 않는다 (이미 먹은 사실, v2 Q61 A).
 */
function removeBoundaryClashes(
  days: readonly (readonly DayOption[])[],
  boundary: WeekBoundary,
  keptDays: readonly boolean[],
): DayOption[][] {
  const lastDay = days.length - 1;
  return days.map((options, day) =>
    options.filter((option) => {
      if (keptDays[day] === true) return true;
      const names = menuNamesOf(option);
      if (day === 0 && sharesAny(names, boundary.previousSundayMenuNames)) {
        return false;
      }
      if (day === lastDay && sharesAny(names, boundary.nextMondayMenuNames)) {
        return false;
      }
      return true;
    }),
  );
}

function isCheaper(a: Rule5Cost, b: Rule5Cost): boolean {
  if (a.missedDays !== b.missedDays) return a.missedDays < b.missedDays;
  return a.distance < b.distance;
}

function isSameCost(a: Rule5Cost, b: Rule5Cost): boolean {
  return a.missedDays === b.missedDays && a.distance === b.distance;
}

function addCost(a: Rule5Cost, b: Rule5Cost): Rule5Cost {
  return {
    missedDays: a.missedDays + b.missedDays,
    distance: a.distance + b.distance,
  };
}

function cheapestOf(costs: readonly (Rule5Cost | null)[]): Rule5Cost | null {
  let cheapest: Rule5Cost | null = null;
  for (const cost of costs) {
    if (cost === null) continue;
    if (cheapest === null || isCheaper(cost, cheapest)) cheapest = cost;
  }
  return cheapest;
}

function indexesWhere<T>(
  items: readonly T[],
  test: (item: T, index: number) => boolean,
): number[] {
  const indexes: number[] = [];
  items.forEach((item, index) => {
    if (test(item, index)) indexes.push(index);
  });
  return indexes;
}

/**
 * 길들의 묶음을 만든다. 규칙 1·2·3·7을 지키는 한 주가 하나도 없으면 null이다.
 *
 * 일요일부터 거꾸로 올라가며 "이 조합에서 시작해 일요일까지 갔을 때 가장 좋은 비용"을 적어 둔다.
 * 그러면 어느 날에서든 "다음 날의 어느 조합으로 가야 가장 좋은 비용을 지키는지"를 바로 알 수 있다.
 */
export function buildWeekGraph(
  dayOptions: readonly (readonly DayOption[])[],
  boundary: WeekBoundary,
  /** keptDays[요일] = 그대로 둘 날인가 (v2 Q61 A). 그대로 둘 이웃한 두 날 사이는 규칙 2를 따지지 않는다. 생략하면 없음. */
  keptDays: readonly boolean[] = [],
): WeekGraph | null {
  const days = removeBoundaryClashes(dayOptions, boundary, keptDays);
  const bothKept = (day: number) =>
    keptDays[day] === true && keptDays[day + 1] === true;
  const lastDay = days.length - 1;

  // 이웃한 날끼리 이름을 여러 번 비교하므로 조합마다 메뉴 이름을 한 번만 꺼내 둔다.
  const menuNames = days.map((options) => options.map(menuNamesOf));

  // bestToEnd[요일][조합] = 그 조합부터 일요일까지의 가장 좋은 비용. 일요일까지 갈 수 없으면 null.
  const bestToEnd: (Rule5Cost | null)[][] = days.map(() => []);
  const nextOptions: number[][][] = days.map(() => []);

  for (let day = lastDay; day >= 0; day--) {
    days[day].forEach((option, index) => {
      if (day === lastDay) {
        bestToEnd[day][index] = option.cost;
        nextOptions[day][index] = [];
        return;
      }
      const tomorrow = days[day + 1];
      const tomorrowCosts = bestToEnd[day + 1];
      const reachable = indexesWhere(
        tomorrow,
        (_, nextIndex) =>
          tomorrowCosts[nextIndex] !== null &&
          (bothKept(day) ||
            !sharesAny(menuNames[day][index], menuNames[day + 1][nextIndex])),
      );
      const cheapest = cheapestOf(reachable.map((next) => tomorrowCosts[next]));
      if (cheapest === null) {
        bestToEnd[day][index] = null;
        nextOptions[day][index] = [];
        return;
      }
      bestToEnd[day][index] = addCost(option.cost, cheapest);
      nextOptions[day][index] = reachable.filter((next) => {
        const cost = tomorrowCosts[next];
        return cost !== null && isSameCost(cost, cheapest);
      });
    });
  }

  const cheapestWeek = cheapestOf(bestToEnd[0]);
  if (cheapestWeek === null) return null;
  const starts = indexesWhere(bestToEnd[0], (cost) => {
    return cost !== null && isSameCost(cost, cheapestWeek);
  });
  return { days, starts, nextOptions };
}
