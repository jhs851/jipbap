/**
 * 크기 고르기 (B3-51, docs/v3-plan.md 8장 묶음 라 ⑪·⑫, decisions 372·378행).
 *
 * "모두 담기"(C-22)에서 확장이 쿠팡 상품 화면의 크기 탭(200g·1kg, 15구·30구 …)을 읽은 뒤,
 * 어느 크기를 몇 개 담을지 고른다. 확장(PC·Safari)이 이 파일을 가져다 쓴다(decisions 378행, stack-v2 E.13.2 (가)).
 *
 * - 기준 총량 T = 담을 개수 × 저장한 상품 1개의 양 (품목 단위, ⑪).
 * - 합이 T와 딱 같은 조합 중, 가장 큰 크기를 가장 많이 쓰는 것. 같으면 그다음 큰 크기를 가장 많이 쓰는 것 (⑫).
 *   예: 200g·500g·1kg, T 1,200 → 1kg × 1 + 200g × 1. 200g·500g, T 800 → 200g × 4. 15구 상품 × 3 → 30구 × 1 + 15구 × 1.
 * - 넘치게 사지 않는다. 합이 T보다 큰 조합은 나오지 않는다.
 * - 같은 크기의 탭이 둘 이상이면 그 크기는 쓰지 않는다(★4, 231행 묶음과 같은 원칙).
 *   저장한 크기가 목록에 없거나 둘 이상이면 결과 없음(null) — 부르는 쪽이 지금 동작으로 담는다(⑪).
 *
 * 이 함수가 하지 않는 것 (부르는 쪽 몫):
 * - 탭 이름 읽기("1kg" → 1000, "30구" → 30)와 묶음 옵션 이름으로도 읽히는 탭 빼기(★2·★3). 실제 쿠팡 HTML을 본 뒤 정한다(F3-35 3번).
 *   kg·L는 이 함수에 넘기기 전에 품목 단위(g·ml)로 바꿔 넘긴다.
 * - "저장한 크기의 탭이 골라져 있을 때만 쓴다"(⑪)의 골라짐 확인.
 * - 담을 개수 0(이번에 뺌)이면 부르지 않는다(B3-51 7번). 넘겨도 null이다.
 *
 * 소수 오차: 크기와 1개의 양을 100배 한 정수로 센다(1개의 양은 소수 두 자리까지, isValidUnitAmount).
 * 그래서 0.1 × 3 같은 소수 계산이나 1.8 × 1000 같은 단위 바꾸기에서 생긴 오차로 합이 어긋나지 않는다.
 * 소수 셋째 자리 이하가 있는 크기는 쓰지 않는다.
 */

/** 고른 크기 하나와 그 개수. size는 받은 목록의 값 그대로다(부르는 쪽이 탭을 찾을 때 === 로 맞춘다). */
export type SizeCount = { size: number; count: number };

export type SizePlanInput = {
  /** 읽은 크기 탭들 (품목 단위. g 품목이면 g, 개 품목이면 개). 순서는 상관없다 */
  sizes: readonly number[];
  /** 저장한 상품 1개의 양 (품목 단위, `unitAmount`) */
  unitAmount: number;
  /** 담을 개수 (계산값 `fillQuantity` 또는 C-21로 바꾼 값). 1 이상 정수 */
  count: number;
};

/** 100배 해서 정수로 센다 (소수 두 자리) */
const SCALE = 100;

/**
 * 셈에 쓰는 표의 칸 수 상한 (크기 수 + 1) × (T ÷ 최대공약수 + 1). 넘으면 결과 없음(지금 동작).
 * 10kg 상품 × 99개를 서로소인 크기 10개로 세어도(약 1,090만 칸) 넘지 않는다. 그보다 큰 경우는 쿠팡 장보기에 없다고 보고,
 * 확장이 멈추거나 느려지는 대신 지금 동작으로 담고 "크기를 고르지 못함"을 보이게 한다.
 */
export const SIZE_PLAN_WORK_LIMIT = 20_000_000;

/** 100배 한 정수. 0 이하·숫자 아님·소수 셋째 자리 이하가 있으면 null */
function toScaled(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const scaled = Math.round(value * SCALE);
  if (scaled <= 0 || !Number.isSafeInteger(scaled)) return null;
  if (Math.abs(scaled - value * SCALE) > 1e-6) return null;
  return scaled;
}

function gcd(a: number, b: number): number {
  let [x, y] = [a, b];
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/**
 * 크기별 개수(큰 크기부터, 개수 0인 크기는 없음) 또는 결과 없음(null).
 * null이면 부르는 쪽이 지금 동작(열린 화면 그대로 × 담을 개수, 231행 묶음 옵션)으로 담고 "크기를 고르지 못함"을 보인다(⑪).
 */
export function planSizes(input: SizePlanInput): SizeCount[] | null {
  const { sizes, unitAmount, count } = input;
  if (!Number.isSafeInteger(count) || count <= 0) return null;
  const saved = toScaled(unitAmount);
  if (saved === null) return null;
  const total = saved * count;
  if (!Number.isSafeInteger(total)) return null;

  // 크기마다 몇 번 나왔나. 같은 크기(100배 정수로 같음)가 둘 이상이면 그 크기는 쓰지 않는다.
  const seen = new Map<number, { size: number; times: number }>();
  for (const size of sizes) {
    const scaled = toScaled(size);
    if (scaled === null) continue;
    const entry = seen.get(scaled);
    if (entry === undefined) seen.set(scaled, { size, times: 1 });
    else entry.times += 1;
  }
  if (seen.get(saved)?.times !== 1) return null;

  // 쓸 수 있는 크기: 하나뿐이고 T 이하. 큰 것부터.
  const usable = [...seen]
    .filter(([scaled, entry]) => entry.times === 1 && scaled <= total)
    .map(([scaled, entry]) => ({ scaled, size: entry.size }))
    .sort((a, b) => b.scaled - a.scaled);

  // 모든 크기와 T의 최대공약수로 나눠 표를 작게 한다 (g 품목 200·500·1000이면 100으로 나눈다).
  const divisor = usable.reduce((acc, s) => gcd(acc, s.scaled), total);
  const target = total / divisor;
  const steps = usable.map((s) => s.scaled / divisor);
  if ((steps.length + 1) * (target + 1) > SIZE_PLAN_WORK_LIMIT) return null;

  // reach[i][t] = 1: i번째부터의 크기들(작은 쪽)로 합 t를 딱 만들 수 있다.
  const reach: Uint8Array[] = new Array(steps.length + 1);
  const none = new Uint8Array(target + 1);
  none[0] = 1;
  reach[steps.length] = none;
  for (let i = steps.length - 1; i >= 0; i--) {
    const here = new Uint8Array(reach[i + 1]);
    const step = steps[i];
    for (let t = step; t <= target; t++) {
      if (here[t - step] === 1) here[t] = 1;
    }
    reach[i] = here;
  }
  // 저장한 크기가 들어 있으므로 늘 만들 수 있다 (saved × count = T).
  if (reach[0][target] !== 1) return null;

  // 큰 크기부터, 남은 양을 작은 크기들로 딱 채울 수 있는 가장 많은 개수.
  const plan: SizeCount[] = [];
  let rest = target;
  for (let i = 0; i < steps.length; i++) {
    let times = Math.floor(rest / steps[i]);
    while (reach[i + 1][rest - times * steps[i]] !== 1) times -= 1;
    if (times > 0) plan.push({ size: usable[i].size, count: times });
    rest -= times * steps[i];
  }
  return plan;
}
