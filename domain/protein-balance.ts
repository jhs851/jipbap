/**
 * 규칙 4: 한 주 점심·저녁의 주 단백질을 고르게 섞는다 (Q3).
 * 분류마다 4회 이하이고, 풀에 활성 레시피가 있는 분류는 1회 이상 나와야 한다.
 *
 * 횟수는 "풀에 있는 분류"의 순서에 맞춘 숫자 배열로 다룬다 (tally[i] = i번째 분류가 나온 횟수).
 */

/** 한 분류가 한 주에 나올 수 있는 최대 횟수. */
const MAX_PER_PROTEIN = 4;

/** 풀에 있는 분류마다 몇 번 나왔는지. */
export type ProteinTally = readonly number[];

/** 4회를 넘긴 횟수의 합. 한 분류가 6번 나왔으면 2다. */
export function countOverLimit(tally: ProteinTally): number {
  return tally.reduce(
    (over, count) => over + Math.max(0, count - MAX_PER_PROTEIN),
    0,
  );
}

/** 풀에는 있는데 한 번도 나오지 않은 분류의 수. */
export function countMissing(tally: ProteinTally): number {
  return tally.filter((count) => count === 0).length;
}

/**
 * 규칙 4를 어긴 정도. 0이면 규칙 4를 지킨 것이다.
 * 4회를 넘긴 횟수와 빠진 분류의 수를 더한다.
 */
export function countBalanceViolations(tally: ProteinTally): number {
  return countOverLimit(tally) + countMissing(tally);
}
