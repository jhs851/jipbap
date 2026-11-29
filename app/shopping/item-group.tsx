import type { ReactNode } from "react";

interface ItemGroupProps {
  title: string;
  /** "집에 있음" 묶음은 제목이 ink-muted다 (docs/design.md 3.2의 6번) */
  muted?: boolean;
  children: ReactNode;
}

/** 품목 묶음 (docs/design.md 3.2): 제목 heading, 위 24·아래 8. 카드 사이 8 */
export function ItemGroup({ title, muted = false, children }: ItemGroupProps) {
  return (
    <section>
      <h2 className={`pt-6 pb-2 text-heading ${muted ? "text-ink-muted" : ""}`}>
        {title}
      </h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}
