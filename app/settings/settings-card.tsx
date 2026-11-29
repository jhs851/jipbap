import { type ReactNode, useId } from "react";

interface SettingsCardProps {
  title: string;
  children: ReactNode;
}

/**
 * 설정 화면의 카드 (docs/design.md 5.1, 1.5): 바탕 surface, 테두리 1px line, 모서리 16, 안쪽 여백 위아래 12·좌우 16.
 * 카드 제목(heading)과 그 아래 항목 사이는 16이다 (입력 항목 사이 16과 같은 값).
 * 카드 제목이 영역의 이름이라 스크린리더가 카드 단위로 건너뛸 수 있다.
 */
export function SettingsCard({ title, children }: SettingsCardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface px-4 py-3"
    >
      <h2 id={titleId} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}
