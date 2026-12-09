/**
 * 크기 탭 이름 읽기 (F3-44 2번, 팀 기본값 ★2·★3, api-v3 10.10 "부르는 쪽 몫" 1·2). 문서를 읽지 않는 순수 함수다.
 *
 * - 품목 단위로 바꾼 크기: g 품목 "200g" → 200, "1kg" → 1000, "0.5kg" → 500 / ml 품목 "500ml" → 500, "1.8L" → 1800 /
 *   개 품목 "30구" → 30 / 그 밖의 품목 단위 u는 "{정수}u" → 그 수.
 * - 크기로 읽지 않는 이름: 곱하기·묶음이 붙은 것("200g × 2팩", "10구 × 2판"), "30개입", 단위가 품목과 다른 것("200g"을 ml 품목에서).
 * - ★3 묶음 옵션이 이긴다: 231행 묶음 옵션 이름("{k}{묶음 단위}", bundle-option.ts bundleOf)으로도 읽히는 탭은 크기로 보지 않는다
 *   (두부 1모 상품의 "2모", 계란 품목의 "2개" — 개수 탭은 묶음이다). 그래서 1단위 상품은 크기 탭이 없다(계산 예 카).
 * 받은 실제 이름은 등심 "200g"·"1kg" 둘뿐이다(stack-v2 E.14.8 (나)). 개수·ml 탭 이름은 미확인이고 더 받지 않는다(decisions 391행 ②) —
 * 실제 이름이 이 규칙과 다르면 규칙을 스스로 넓히지 않고 "크기를 고르지 못함"으로 빠진다(F3-44 2·6번).
 */
import type { CartUnit } from "../cart-targets.ts";
import { bundleOf, bundleUnitsFor } from "../content/bundle-option.ts";

/** 공백·줄바꿈·폭 없는 글자를 지운다 (bundle-option.ts와 같은 기준) */
function compact(text: string): string {
  return text.replace(/[\s​-‍⁠﻿]+/g, "");
}

/** 정수 또는 소수 (소수는 kg·L에만) */
const INTEGER = "(\\d+)";
const DECIMAL = "(\\d+(?:\\.\\d+)?)";

/** "1.8" × 1000을 소수 오차 없이 (소수 둘째 자리까지 남긴다, size-plan.ts가 100배 정수로 센다) */
function times1000(text: string): number {
  return Math.round(Number(text) * 1000 * 100) / 100;
}

function read(pattern: string, text: string): string | null {
  return new RegExp(`^${pattern}$`).exec(text)?.[1] ?? null;
}

/** 단위 하나로 읽기: 정수 "{n}{unit}" */
function integerOf(text: string, unit: string): number | null {
  const n = read(`${INTEGER}${unit}`, text);
  return n === null ? null : Number(n);
}

/** 큰 단위 하나로 읽기: "{n}{big}" (소수 가능) → n × 1000 */
function thousandsOf(text: string, big: string): number | null {
  const n = read(`${DECIMAL}${big}`, text);
  return n === null ? null : times1000(n);
}

/** 품목 단위로 읽은 크기 (읽지 못하면 null). 0 이하는 null */
function sizeOf(text: string, itemUnit: string): number | null {
  const value = (() => {
    switch (itemUnit) {
      case "g":
        return integerOf(text, "g") ?? thousandsOf(text, "kg");
      case "ml":
        return (
          integerOf(text, "ml") ??
          integerOf(text, "mL") ??
          thousandsOf(text, "L") ??
          thousandsOf(text, "l")
        );
      case "개":
        // "30개"는 ★3으로 이미 묶음이다
        return integerOf(text, "구");
      default:
        return integerOf(text, itemUnit);
    }
  })();
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * 탭 이름 → 품목 단위의 크기, 또는 크기로 읽지 않음(null).
 * itemUnit: 품목 단위(g·ml·개·모 …). cartUnit: 수량 단위(묶음 옵션 이름도 이 단위와 "개"로 찾는다, cart-targets.ts).
 */
export function parseSizeTabName(
  name: string | null | undefined,
  itemUnit: string,
  cartUnit: CartUnit,
): number | null {
  const text = compact(name ?? "");
  if (text === "") return null;
  // ★3: 묶음 옵션 이름으로도 읽히면 크기가 아니다 ("2개"·"2모")
  if (bundleOf(text, bundleUnitsFor(cartUnit)) !== null) return null;
  return sizeOf(text, itemUnit);
}
