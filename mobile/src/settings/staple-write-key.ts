/** 상시 재고 묶음의 쓰기(추가·해제·새 재료 만들기)가 함께 쓰는 열쇠. 하나가 진행되는 동안 묶음의 다른 쓰기를 막는다 (v2 5.4, design-v3 40.1) */
export const STAPLE_WRITE_KEY = ["staple-write"] as const;
