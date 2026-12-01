// biome-ignore-all lint/suspicious/noArrayIndexKey: 처리방침은 빌드 때 한 번 그리는 정적 글이라 순서가 바뀌지 않는다
import type { Inline } from "../../domain/simple-markdown.ts";

/** 처리방침 한 줄의 글자. 굵은 부분만 strong으로 그린다 (domain/simple-markdown.ts). */
export function InlineText({ inlines }: { inlines: readonly Inline[] }) {
  return inlines.map((inline, index) =>
    inline.bold ? (
      <strong key={index} className="font-bold">
        {inline.text}
      </strong>
    ) : (
      <span key={index}>{inline.text}</span>
    ),
  );
}
