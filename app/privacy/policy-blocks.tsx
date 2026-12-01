// biome-ignore-all lint/suspicious/noArrayIndexKey: 처리방침은 빌드 때 한 번 그리는 정적 글이라 순서가 바뀌지 않는다
import type { Block } from "../../domain/simple-markdown.ts";
import { InlineText } from "./inline-text.tsx";
import { PolicyTable } from "./policy-table.tsx";

/** 처리방침 본문 블록들 (domain/simple-markdown.ts의 결과)을 차례로 그린다. 토큰만 쓴다. */
export function PolicyBlocks({ blocks }: { blocks: readonly Block[] }) {
  return blocks.map((block, index) => {
    // 모든 경우가 return한다 (block.kind는 넷뿐이다)
    switch (block.kind) {
      case "heading":
        return block.level === 1 ? (
          <h1 key={index} className="mt-10 text-title">
            <InlineText inlines={block.inlines} />
          </h1>
        ) : (
          <h2 key={index} className="mt-8 text-heading">
            <InlineText inlines={block.inlines} />
          </h2>
        );
      case "paragraph":
        return (
          <p key={index} className="mt-3">
            <InlineText inlines={block.inlines} />
          </p>
        );
      case "list":
        return (
          <ul key={index} className="mt-3 list-disc space-y-2 pl-5">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <InlineText inlines={item} />
              </li>
            ))}
          </ul>
        );
      case "table":
        return (
          <PolicyTable key={index} header={block.header} rows={block.rows} />
        );
      default:
        return null;
    }
  });
}
