import type { ReactNode } from "react";

interface ScreenTitleProps {
  children: ReactNode;
}

// 화면 제목 (docs/design.md 1.4의 title-lg, 1.5의 "화면 제목 위 16, 아래 8")
export function ScreenTitle({ children }: ScreenTitleProps) {
  return <h1 className="pt-4 pb-2 text-title-lg">{children}</h1>;
}
