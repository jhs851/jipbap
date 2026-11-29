import type { ScrollViewInstance } from "react-native";

/**
 * 스크롤 내용의 y(내용 맨 위에서 잰 값)가 내비게이션 막대 바로 아래 + gap에 오도록 스크롤한다
 * (docs/design-v2.md 8장 7번: "요일 줄의 위 끝이 내비게이션 막대 바로 아래 + 8").
 *
 * 내비게이션 막대가 내용 위에 떠 있든(내용이 막대 밑에서 시작하고 iOS가 안쪽 여백을 더함) 아니든 맞도록,
 * 스크롤 뷰의 창 안 위치와 막대 높이로 계산한다:
 * 화면에서 내용 y가 보이는 곳 = 스크롤 뷰 위 끝 − 스크롤 위치 + y 이므로
 * 스크롤 위치 = 스크롤 뷰 위 끝 + y − (막대 높이 + gap).
 */
export function scrollContentYBelowHeader(
  scrollView: ScrollViewInstance | null,
  contentY: number,
  headerHeight: number,
  gap: number,
  animated: boolean,
): void {
  if (scrollView === null) return;
  scrollView.measureInWindow((_x, top) => {
    scrollView.scrollTo({
      y: top + contentY - (headerHeight + gap),
      animated,
    });
  });
}
