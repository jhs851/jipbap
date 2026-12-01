/**
 * 동의 시트의 화면 설정 (design-v3 33.2, v2 1.12): iOS 시트, 크게 한 단계, 손잡이. 위쪽 막대는 시트가 직접 그린다.
 * 탭마다 자기 Stack에 같은 설정으로 둔다 (대화 막대가 4개 탭 모두에 있다).
 */
export const CONSENT_SHEET_OPTIONS = {
  presentation: "formSheet" as const,
  sheetAllowedDetents: [1],
  sheetGrabberVisible: true,
  headerShown: false,
};
