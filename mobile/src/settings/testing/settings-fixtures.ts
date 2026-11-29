import type { FakeServer } from "../../testing/fake-server";

/** 상시 재고 예시 (v1 시드와 같은 모양): 해제할 수 없는 5개(단위 없음), 단백질 파우더, 상시 재고가 아닌 재료 몇 개 */
export function exampleStapleRows(): FakeServer["stapleRows"] {
  return [
    { id: 1, name: "김치", unit: null, isStaple: true },
    { id: 2, name: "다진마늘", unit: null, isStaple: true },
    { id: 3, name: "고추장", unit: null, isStaple: true },
    { id: 4, name: "올리브유", unit: null, isStaple: true },
    { id: 5, name: "소금·후추", unit: null, isStaple: true },
    { id: 6, name: "단백질 파우더", unit: "스쿱", isStaple: true },
    { id: 7, name: "양파", unit: "개", isStaple: false },
    { id: 8, name: "두부", unit: "모", isStaple: false },
    { id: 9, name: "계란", unit: "개", isStaple: false },
  ];
}
