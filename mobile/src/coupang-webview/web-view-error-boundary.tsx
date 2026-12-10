import { Component, type ReactNode } from "react";

type WebViewErrorBoundaryProps = {
  /** 웹뷰가 그려지다 던짐 (라이브러리를 불러오지 못함 포함) */
  onError: () => void;
  children: ReactNode;
};

type WebViewErrorBoundaryState = { failed: boolean };

/**
 * 앱 안 쿠팡 웹뷰를 감싸는 오류 경계 (F3-54 4번 "웹뷰가 그려지다 오류를 냄").
 * 던지면 아무것도 그리지 않고 부르는 쪽에 알린다 — 앱은 꺼지지 않고 그 회의 담기·저장만 멈춘다.
 * 같은 경계를 다시 쓰지 않는다: 다시 시도는 사람이 입구를 다시 눌러 새 화면을 열 때다(팀 기본값 17).
 */
export class WebViewErrorBoundary extends Component<
  WebViewErrorBoundaryProps,
  WebViewErrorBoundaryState
> {
  state: WebViewErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): WebViewErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
