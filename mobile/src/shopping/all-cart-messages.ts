/** 장보기의 "모두 담기" 단추와 알림 (design-v3 54.2) */
export const ALL_CART = {
  label: "모두 담기",
  labelWithCount: (n: number) => `모두 담기 (${n})`,
  loading: "불러오는 중…",
  consentHint:
    "처음 한 번 쿠팡 자동 담기 안내를 읽고 동의하면 담을 수 있습니다.",
  empty: {
    "no-saved":
      "상품을 저장한 품목이 없습니다. 품목의 쿠팡 상품 저장을 먼저 해 주세요.",
    "all-carted": "오늘 담을 품목을 모두 담았습니다.",
    nothing: "지금 담을 품목이 없습니다.",
  },
  /** ★7: "자동 담기"라는 낱말을 쓰지 않는다 (52.2 403 문구) */
  turnedOff: "지금은 이 기능을 쓸 수 없습니다. 목록을 새로 불러왔습니다.",
  readFailed:
    "목록을 새로 불러오지 못해 담기를 시작하지 않았습니다. 잠시 뒤 다시 해 주세요.",
} as const;
