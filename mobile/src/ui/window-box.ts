import type { HostInstance } from "react-native";

export type WindowBox = { y: number; height: number };

/** 뷰의 창 기준 위 끝과 높이 (스크롤 자리를 정하는 훅들이 함께 쓴다) */
export function windowBox(view: HostInstance): Promise<WindowBox> {
  return new Promise((resolve) => {
    view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });
}
