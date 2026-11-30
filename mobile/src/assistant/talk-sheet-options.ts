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
