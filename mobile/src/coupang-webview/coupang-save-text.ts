/**
 * 앱 웹뷰 쿠팡 상품 저장의 글 (design-v3 55장 — 문구는 명세의 굵은 글자 그대로, 1개의 양 검사 문구는 v2 20.6·20.14).
 */

export const COUPANG_SAVE_TEXT = {
  /** 머리 제목 (55.3) */
  title: (name: string) => `${name} 상품 저장`,
  /** 장보기 글자 버튼 (55.2) */
  entrySave: "쿠팡 상품 저장",
  entryChange: "저장한 상품 바꾸기",
  entryHint: "앱 안 쿠팡 화면이 열립니다",
  /** 아래 판 한 줄 막대 (55.4, 55.14-3 안 A) */
  opening: "쿠팡 화면을 여는 중…",
  notProduct: "상품을 눌러 상품 화면을 열면 저장할 수 있습니다.",
  readingName: "상품 이름을 읽는 중…",
  nowViewing: "지금 보는 상품",
  savedLabel: "저장한 상품",
  otherLabel: "저장한 상품과 다른 상품",
  nameUnread: "상품 이름을 읽지 못해 저장할 수 없습니다.",
  reload: "새로 고치기",
  saveThis: "이 상품 저장",
  changeThis: "이 상품으로 바꾸기",
  /** "…" 단추의 VoiceOver 이름과 메뉴 항목 */
  menu: "저장한 상품 메뉴",
  fixAmount: "1개의 양 고치기",
  remove: "저장한 상품 지우기",
  removing: "저장한 상품을 지우는 중…",
  noAmount: "1개의 양 없음",
  manualCount: "수량은 직접",
  /** 1개의 양 입력 (55.5) */
  amountTitleSave: (name: string) => `${name}에 이 상품을 저장합니다`,
  amountTitleFix: (name: string) => `${name}의 1개의 양을 고칩니다`,
  amountLabel: "1개에 든 양",
  amountHelp: {
    g: "상품 이름에 적힌 무게를 넣어 주세요. 예: 500 g 상품이면 500",
    ml: "상품 이름에 적힌 용량을 ml로 넣어 주세요. 예: 1 L 상품이면 1000",
    other: "상품 하나에 든 개수를 넣어 주세요. 예: 12개입이면 12",
  },
  amountNotUsed: "이 품목은 수량을 채우지 않아 1개에 든 양을 넣지 않습니다.",
  cancel: "취소",
  save: "저장",
  saving: "저장 중…",
  /** 저장 실패 알림 줄 (55.5 표) */
  failure: {
    productUrl:
      "이 화면의 주소는 상품으로 저장할 수 없습니다. 쿠팡 상품 화면에서 다시 눌러 주세요.",
    productName:
      "이 상품의 이름을 저장할 수 없습니다. 다른 상품을 골라 주세요.",
    offline:
      "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
    other: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
    remove: "지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  },
  /** 장보기 품목 칸 완료 알림 줄 (55.5·55.7) */
  done: {
    saved: (name: string) => `${name}에 쿠팡 상품을 저장했습니다.`,
    changed: (name: string) => `${name}의 쿠팡 상품을 바꿨습니다.`,
    fixed: (name: string) => `${name}의 1개의 양을 고쳤습니다.`,
    removed: (name: string) => `${name}의 저장한 쿠팡 상품을 지웠습니다.`,
  },
  /** 지우기 경고창 (55.7) */
  removeAlert: {
    title: "저장한 상품을 지울까요?",
    body: (name: string) =>
      `${name}에 저장한 쿠팡 상품을 지웁니다. 다시 쓰려면 상품을 다시 찾아 저장해야 합니다.`,
    cancel: "취소",
    confirm: "지우기",
  },
  /** 웹뷰가 열리지 않음·인터넷 없음 (55.6) */
  webviewFailed: {
    title: "쿠팡 화면을 열지 못했습니다",
    body: "앱 안에서 쿠팡 화면을 열지 못해 지금은 상품을 저장할 수 없습니다. 장보기의 쿠팡 버튼으로 찾아 담아 주세요.",
    action: "닫기",
  },
  offline: {
    title: "인터넷에 연결되어 있지 않습니다",
    body: "연결을 확인한 뒤 다시 열어 주세요.",
    action: "다시 불러오기",
  },
} as const;
