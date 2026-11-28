/**
 * 시드를 받는 난수 (docs/stack.md 3.9). 같은 시드면 언제 어디서 돌려도 같은 수열이 나온다.
 * 식단 생성은 Math.random()을 쓰지 않고 이 함수만 쓴다. 그래야 테스트가 매번 같은 결과를 낸다 (B-06 6번).
 */

/** 0 이상 1 미만의 수를 하나씩 돌려주는 함수. */
export type Random = () => number;

/**
 * mulberry32. 32비트 정수 하나를 상태로 갖는 작은 난수 생성기다.
 * 시드는 32비트 부호 없는 정수로 바꿔 쓴다 (소수점 아래는 버리고, 2^32 이상은 나머지를 쓴다).
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 목록에서 하나를 고른다. 빈 목록이면 고를 것이 없으므로 오류다. */
export function pickOne<T>(items: readonly T[], random: Random): T {
  if (items.length === 0) throw new Error("빈 목록에서는 고를 수 없다");
  return items[Math.floor(random() * items.length)];
}

/** 순서를 섞은 새 배열을 돌려준다 (Fisher-Yates). 받은 배열은 바꾸지 않는다. */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

/**
 * 무게에 비례하는 확률로 하나를 고른다. 무게가 0인 것은 뽑히지 않는다.
 * 무게의 합이 0이면 고를 것이 없으므로 오류다.
 */
export function pickWeighted<T>(
  items: readonly T[],
  weights: readonly number[],
  random: Random,
): T {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) throw new Error("무게의 합이 0이면 고를 수 없다");

  let remaining = random() * total;
  let lastPositive = -1;
  for (let index = 0; index < items.length; index++) {
    if (weights[index] <= 0) continue;
    lastPositive = index;
    remaining -= weights[index];
    if (remaining < 0) return items[index];
  }
  // 소수 계산의 오차로 끝까지 온 경우다. 무게가 있는 마지막 것을 고른다.
  return items[lastPositive];
}
