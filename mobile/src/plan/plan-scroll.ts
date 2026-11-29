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
  end?: ScrollEnd,
): void {
  if (scrollView === null) return;
  scrollView.measureInWindow((_x, top) => {
    const target = top + contentY - (headerHeight + gap);
    scrollView.scrollTo({
      y: end === undefined ? target : Math.min(target, maxOffsetOf(end)),
      animated,
    });
  });
}

/**
 * 스크롤 끝 (docs/design-v2.md 1.6 "스크롤 끝의 아래 여백", 2.4): 내용이 짧아 목표에 못 가면 끝에서 멈춘다.
 * 끝은 iOS가 아래에 더한 여백(탭 바 높이 = 화면 안의 아래 안전 영역)까지 포함한 곳이라, 그 자리에서
 * 마지막 덩어리의 아래 여백 24가 탭 바 위 끝에서 잡힌다.
 * React Native의 scrollTo는 이 여백을 모르고 내용 높이에서 멈추므로(scrollToOverflowEnabled를 켜야 넘어간다),
 * 끝을 직접 계산해 그 이상 가지 않게 한다.
 */
export type ScrollEnd = {
  contentHeight: number;
  viewportHeight: number;
  bottomInset: number;
};

function maxOffsetOf({
  contentHeight,
  viewportHeight,
  bottomInset,
}: ScrollEnd): number {
  return contentHeight + bottomInset - viewportHeight;
}
