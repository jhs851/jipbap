/**
 * 대화 시트의 화면 설정 (docs/design-v2.md 1.12, 16.2): iOS 시트, 중간·크게 두 단계, 처음에는 중간, 손잡이가 보인다.
 * 위쪽 막대는 시트가 직접 그린다. 탭마다 자기 Stack에 같은 설정으로 둔다 (대화 막대는 4개 탭 모두에 있다).
 */
export const TALK_SHEET_OPTIONS = {
  presentation: "formSheet" as const,
  sheetAllowedDetents: [0.5, 1],
  sheetInitialDetentIndex: 0,
  sheetGrabberVisible: true,
  headerShown: false,
};

/** 결과·② 내용·대화 모양이 된 뒤의 높이 단계: 크게 하나 (design-v3 45.2 "시트 높이", decisions 365행). 새 대화로·② 뒤에도 시트를 닫을 때까지 그대로 */
export const TALK_CONVERSATION_DETENTS = [1];
