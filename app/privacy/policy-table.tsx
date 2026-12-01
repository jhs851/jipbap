// biome-ignore-all lint/suspicious/noArrayIndexKey: 처리방침은 빌드 때 한 번 그리는 정적 글이라 순서가 바뀌지 않는다
import type { Inline } from "../../domain/simple-markdown.ts";
import { InlineText } from "./inline-text.tsx";

/** 처리방침의 표. 열이 많아 좁은 화면에서는 표만 가로로 넘긴다 (페이지 전체는 가로로 넘치지 않는다). */
export function PolicyTable({
  header,
  rows,
}: {
  header: readonly Inline[][];
  rows: readonly Inline[][][];
}) {
  return (
    <div className="mt-3 overflow-x-auto rounded-control border border-line">
      <table className="w-full min-w-max border-collapse text-left text-caption">
        <thead className="bg-surface-muted">
          <tr>
            {header.map((cell, index) => (
              <th
                key={index}
                scope="col"
                className="max-w-64 px-3 py-2 align-top font-bold"
              >
                <InlineText inlines={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-line">
              {row.map((cell, index) => (
                <td key={index} className="max-w-64 px-3 py-2 align-top">
                  <InlineText inlines={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
