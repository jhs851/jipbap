/**
 * 디자인 토큰 (docs/design-v2.md 1.15). 값은 명세의 표를 그대로 옮겼다.
 * 화면 코드에는 숫자·색 값을 쓰지 않고 이 이름만 쓴다. 명세에 없는 값은 여기에 더하지 않는다.
 */
import * as Haptics from "expo-haptics";

/** 색 두 벌 (1.4 표). 두 벌 모두 같은 키 13개다. */
export const color = {
  light: {
    canvas: "#F2F2F7",
    surface: "#FFFFFF",
    surfaceMuted: "#E5E5EA",
    line: "#C6C6C8",
    lineStrong: "#6B7380",
    ink: "#000000",
    inkMuted: "#5A6270",
    inkDisabled: "#9AA1AC",
    accent: "#3D4CC2",
    onAccent: "#FFFFFF",
    ok: "#17703C",
    warn: "#A34A08",
    danger: "#C62828",
  },
  dark: {
    canvas: "#000000",
    surface: "#1C1C1E",
    surfaceMuted: "#2C2C2E",
    line: "#38383A",
    lineStrong: "#8A919C",
    ink: "#FFFFFF",
    inkMuted: "#A0A6B0",
    inkDisabled: "#6B7280",
    accent: "#A5B4FC",
    onAccent: "#000000",
    ok: "#6FCF97",
    warn: "#F2A65A",
    danger: "#FF8A80",
  },
} as const;

export type ColorToken = keyof (typeof color)["light"];
export type Colors = Record<ColorToken, string>;

/** 굵기 세 가지 (1.5). */
export const fontWeight = {
  regular: "400",
  semibold: "600",
  bold: "700",
} as const;

/** 글자 단계 (1.5 표, 기본 글자 크기일 때의 값). largeTitle은 시스템 내비게이션 막대가 그리므로 없다. */
export const font = {
  /** 로그인 첫 화면의 앱 이름에만 (design-v3 31.3, iOS Title 1) */
  title1: { fontSize: 28, lineHeight: 34, fontWeight: fontWeight.bold },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: fontWeight.bold },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: fontWeight.semibold },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: fontWeight.semibold },
  body: { fontSize: 17, lineHeight: 22, fontWeight: fontWeight.regular },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: fontWeight.regular },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: fontWeight.regular },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: fontWeight.regular },
} as const;

/** 다이내믹 타입 배율의 기준 (1.5). */
export const fontScale = {
  /** 이 배율 이상이면 나란한 두 덩어리를 위아래로 쌓는다. */
  stackAt: 1.5,
  /** 요일 줄 글자가 커지는 한도. */
  dayRowMax: 1.3,
  /** 레시피 그림이 글자를 따라 커지는 한도 (design-v3 39.4) */
  recipeIconMax: 1.5,
  /** 대화 막대 글자·sparkles가 커지는 한도: 가장 큰 일반 크기 xxxLarge (v2 1.5·16.1, 2026-12-07 심바 결정) */
  talkBarMax: 1.35,
  /** 앱이 그리는 시트 머리 제목이 커지는 한도 (design-v3 33.2-1, 45.17 AX5 다시 캡처 뒤) */
  sheetTitleMax: 1.35,
} as const;

/** 간격 (1.6). 4의 배수만 쓴다. 예외는 xxxs 2 하나(요일 칸 안의 줄 사이에만). */
export const space = {
  xxxs: 2,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/** 모서리 (1.6). `full`(지름의 절반)은 부품의 지름에서 계산한다. */
export const radius = {
  control: 12,
  group: 16,
} as const;

/** 비율 (design-v3 31.11). */
export const ratio = {
  /** 쿠팡 로그인 판 안내 띠의 최대 높이, 창 높이 대비 (design-v3 54.6·54.13) */
  signInNoticeMax: 0.3,
  /** 담는 동안 진행 판의 최대 높이, 창 높이 대비 (54.12·54.13) */
  cartProgressMax: 0.5,
  /** 앱 웹뷰 상품 저장 1개의 양 입력 판의 최대 높이, 창 높이 대비 — 키보드가 내려가 있을 때 (55.3·55.8, 55.14-3 안 A) */
  savePanelMax: 0.5,
  /** 앱 웹뷰 상품 저장 한 줄 막대의 최대 높이, 창 높이 대비 — 글자 배율 1.5 이상에서 쌓을 때 (design-v3 55.14-3 안 A) */
  saveBarMax: 0.35,
  /** 로그인 첫 화면의 앱 아이콘 그림 모서리 = 크기 × 이 값 (연속 곡선 borderCurve continuous, 31.3) */
  appIconCorner: 0.2237,
} as const;

/** 고정 크기 (1.6). 모두 최소값이다. */
export const size = {
  /** 대화 입력칸의 보내기 아이콘 (16.2) */
  iconSend: 28,
  /** 말풍선 반대쪽 빈 폭 (v3 design-v3 45.3). 글자 배율 1.5 이상이면 space.md 16 */
  bubbleInset: 48,
  hit: 44,
  buttonLarge: 50,
  row: 44,
  weekNav: 44,
  weekStatus: 32,
  dayCell: 68,
  /** 요일 칸 날짜 원의 최소 지름. 지름 = max(24, 날짜 글자 줄 높이 + space.xxs) */
  dateCircle: 24,
  overviewRow: 56,
  /** 초안 훑어보기 왼쪽 열 폭. 글자 배율을 곱한다 */
  overviewDateColumn: 72,
  mealRow: 76,
  check: 24,
  moreButton: 32,
  iconSmall: 13,
  /** 앱 웹뷰 상품 저장 막대의 "…" 단추 아이콘 `ellipsis.circle` (design-v3 55.14-3, 누르는 영역은 hit) */
  iconMenu: 22,
  iconButton: 20,
  iconState: 32,
  /** 앱 웹뷰 담기 확인의 품목 줄 최소 높이 (design-v3 54.5·54.13 자리 값) */
  cartRow: 64,
  /** 앱 웹뷰 담기 확인의 개수 칸 폭 (54.5·54.13, 높이는 hit) */
  cartCount: 52,
  /** 앱 웹뷰 담기 결과의 상태 글자 칸 폭의 최소값 (54.8·54.13. 배율을 따라 커짐 — 54.12, cart-result-mark-width.ts) */
  resultMark: 20,
  /** 앱 웹뷰 상품 저장의 "1개에 든 양" 숫자 칸 폭 (design-v3 55.5, 높이는 입력 줄 hit) */
  amountField: 120,
  /** 로그인 첫 화면의 앱 아이콘 그림 (design-v3 31.3·31.11). 글자 배율을 곱하지 않는다. 보통 */
  appIcon: 112,
  /** 같은 그림, 안전 영역 안 높이가 낮은 창 (700 미만) */
  appIconCompact: 80,
  /** 같은 그림, 큰 글자 (배율 1.5 이상) */
  appIconSmall: 64,
  /** Google 로그인 단추의 "G" 로고 (design-v3 31.3). 글자 배율을 곱한다 */
  googleLogo: 20,
  /** 레시피 그림 (design-v3 39.3): 목록·휴지통·레시피 보기 머리 28, 식단 끼니 칸·교체 후보 24, 훑어보기 16. 배율은 1.5까지 곱한다 */
  recipeIcon: { list: 28, meal: 24, inline: 16 },
  /** 한 줄 값 칸·글자 칸의 위아래 여백: body 22 + 11 × 2 = row 44 (1.6, 4의 배수 예외, design-v3 58.12 7번) */
  valueRowInset: 11,
  /** 두 줄 이상인 목록 칸의 위아래 여백 (1.6, 4.1 레시피 목록, design-v3 58.2·58.3-1) */
  listRowInset: 10,
} as const;

/**
 * 브랜드 색 (design-v3 31.11): Google 로그인 단추에만 쓴다 (Google "Sign in with Google branding guidelines", 2026-12-01).
 * 앱의 다른 곳에 쓰지 않는다. 테두리는 1 (안쪽).
 */
export const brand = {
  google: {
    light: { fill: "#FFFFFF", stroke: "#747775", ink: "#1F1F1F" },
    dark: { fill: "#131314", stroke: "#8E918F", ink: "#E3E3E3" },
  },
} as const;

/** 테두리 두께 (1.6). 구분선은 StyleSheet.hairlineWidth이고 토큰이 아니다. */
export const borderWidth = {
  control: 1,
  ring: 1.5,
  /** 초점이 간 칸의 테두리 (앱 웹뷰 담기 확인의 개수 칸, design-v3 54.5 "초점이면 2 accent") */
  focus: 2,
} as const;

/** 로딩 뼈대의 폭 (1.6). 높이는 그 자리 글자의 줄 높이 × 글자 배율, 덩어리 자리는 계산식. */
export const skeleton = {
  lineWidth: 160,
  dayStatusWidth: 24,
} as const;

/**
 * 끼니가 지나간 것으로 보는 시각 (10.2, 11.5). 한국 시간 "HH:MM".
 * 점심·저녁은 설정의 평가 요청 시각의 처음 값이고 사용자가 바꾼다 (Q39 B). 간식은 고정이다.
 * 위젯의 다음 끼니와 평가 요청 알림이 함께 쓴다.
 */
export const mealTime = {
  snackDone: "17:00",
  lunchDoneDefault: "14:00",
  dinnerDoneDefault: "21:00",
} as const;

/** 화면 폭에 따른 배치 (1.16, iPhone Duo). */
export const layout = {
  /** 넓은 배치 한 칸의 내용 폭 한도. 글자 배율을 곱해 쓴다. */
  readableMax: 672,
  /** 가로 크기 등급을 읽을 수 없을 때만 쓰는 대비 값. 창 폭이 이 값 이상이면 넓은 배치. */
  wideAtWidth: 600,
} as const;

/** 서버를 기다리는 한도, 밀리초 (1.17). 넘으면 읽기 실패·저장 실패·AI 실패로 본다. */
export const timeout = {
  read: 15000,
  write: 20000,
  /** 말로 시키기 (16.3) */
  assistant: 60000,
  /** 레시피 삭제 확인 창 앞에서 기준 조합 수를 기다리는 한도 (design-v3 36.1) */
  comboPreview: 5000,
  /** 레시피 저장 전 싫어하는 재료 검사 (design-v3 43.2, api-v3 7장 be 값 8초) */
  dislikeCheck: 8000,
  /** 대화 turn_in_progress 자동 다시 보내기 간격 (v3 design-v3 45.5) */
  turnRetry: 2000,
  /** 분량 빔 줄을 칸 밖 +1큰술·+1작은술로 채울 때 마지막 누름 뒤 입력이 끝났다고 보는 간격 (v3 design-v3 58.7-5 4번) */
  amountSettle: 1000,
  /** 사진으로 영양 채우기: 사진 올림 + AI 한 번 (v3 design-v3 60.3, v2 1.15) */
  photoRead: 60000,
} as const;

/** 투명도 (1.7, 1.11). */
export const opacity = {
  pressed: 0.7,
  skeletonMin: 0.5,
} as const;

/** 움직임 시간, 밀리초 (1.7, 1.11, 2.4). */
export const duration = {
  press: 100,
  skeletonCycle: 1200,
  fold: 200,
} as const;

/** 진동 (1.10 표). 어느 동작에 무엇을 쓰는지는 1.10의 동작별 목록이 정한다. */
export const haptic = {
  success: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
} as const;
