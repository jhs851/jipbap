/**
 * 구매 단위로 올림 (B-16 1~4번, SPEC 5장-4). DB도 화면도 모르는 순수 함수다.
 *
 * - 묶음 크기가 없는 재료(고기 g, 숙주 봉, 바나나 개, 양파 개, 마늘 쪽)는 필요량 그대로 산다.
 * - 묶음 크기가 1뿐인 재료(두부 모, 즉석 현미밥 개)는 정수로 올린다. 1.5모 → 2모.
 * - 묶음 크기가 여럿인 재료(계란 10구·15구 판)는 묶음을 섞어 남는 양이 가장 적은 조합을 고르고,
 *   남는 양이 같으면 묶음 수가 적은 조합을 고른다 (Q9). 12개 → 15구 1판, 18개 → 10구 2판.
 */

/** 같은 크기의 묶음 몇 개. 계란 10구 2판은 { size: 10, count: 2 }다. */
export type PackCount = {
  size: number;
  count: number;
};

export type Purchase = {
  /** 사는 양 (재료의 단위). 계란 10구 1판 + 15구 1판이면 25다. */
  amount: number;
  /**
   * 묶음 조합. 묶음 크기가 1보다 큰 재료(계란)만 값이 있고, 크기 오름차순이다.
   * 묶음이 없거나 크기 1 묶음뿐인 재료(두부, 현미밥)는 null이다. 그때는 amount만 보면 된다.
   */
  packs: readonly PackCount[] | null;
};

/** 소수 둘째 자리에서 생긴 오차(2.0000000001 등)로 하나 더 올리지 않게 정리한 뒤 올린다. */
function ceilAmount(value: number): number {
  return Math.ceil(Math.round(value * 100) / 100);
}

/**
 * 필요한 양 이상이 되는 묶음 조합 가운데 남는 양이 가장 적고, 같으면 묶음 수가 가장 적은 것.
 * 동전 거스름 문제와 같은 방식이다: 합계 t를 만드는 최소 묶음 수를 0부터 차례로 채운 뒤,
 * 필요량 이상인 가장 작은 t를 고른다. 같은 t·같은 묶음 수의 조합이 여럿이면 큰 묶음을 먼저 쓴다.
 */
function bestPacks(needed: number, sizes: readonly number[]): PackCount[] {
  const target = ceilAmount(needed);
  const largest = Math.max(...sizes);
  const limit = target + largest;
  // fewest[t]: 합계가 정확히 t인 조합의 최소 묶음 수. 만들 수 없으면 Infinity.
  // lastSize[t]: 그 조합에 마지막으로 더한 묶음 크기 (조합을 되짚는 데 쓴다).
  const fewest: number[] = [0];
  const lastSize: number[] = [0];
  const descending = [...sizes].sort((a, b) => b - a);
  for (let total = 1; total <= limit; total += 1) {
    fewest[total] = Number.POSITIVE_INFINITY;
    lastSize[total] = 0;
    for (const size of descending) {
      if (size <= total && fewest[total - size] + 1 < fewest[total]) {
        fewest[total] = fewest[total - size] + 1;
        lastSize[total] = size;
      }
    }
  }

  let total = target;
  while (total <= limit && !Number.isFinite(fewest[total])) total += 1;
  // 가장 큰 묶음 하나를 더하면 언제나 target 이상이 되므로 여기까지 오지 않는다.
  if (total > limit) throw new Error(`묶음 조합을 찾지 못했다: ${needed}`);

  const counts = new Map<number, number>();
  for (let rest = total; rest > 0; rest -= lastSize[rest]) {
    const size = lastSize[rest];
    counts.set(size, (counts.get(size) ?? 0) + 1);
  }
  return [...counts]
    .map(([size, count]) => ({ size, count }))
    .sort((a, b) => a.size - b.size);
}

/**
 * 필요량을 구매량으로 올린다.
 * packSizes가 null이면 묶음이 없는 재료다. 묶음 크기는 1 이상의 정수다 (DB 제약).
 * neededAmount가 0 이하면 넘긴 쪽의 실수다 (장보기 목록에는 쓰인 품목만 들어 있다).
 */
export function purchaseOf(
  neededAmount: number,
  packSizes: readonly number[] | null,
): Purchase {
  if (!(neededAmount > 0)) {
    throw new Error(`필요량은 0보다 커야 한다: ${neededAmount}`);
  }
  if (packSizes === null || packSizes.length === 0) {
    return { amount: neededAmount, packs: null };
  }
  if (packSizes.some((size) => !Number.isInteger(size) || size < 1)) {
    throw new Error(`묶음 크기는 1 이상의 정수여야 한다: ${packSizes}`);
  }
  if (packSizes.every((size) => size === 1)) {
    return { amount: ceilAmount(neededAmount), packs: null };
  }
  const packs = bestPacks(neededAmount, packSizes);
  return {
    amount: packs.reduce((sum, pack) => sum + pack.size * pack.count, 0),
    packs,
  };
}
