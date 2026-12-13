/**
 * `pnpm prod-read` 결과 찍기 (순수, api-v3 19.12). 표(Markdown 표 모양) 또는 JSON.
 * 값은 DB가 준 글자 그대로다(prod-read.ts가 날짜·숫자를 바꾸지 않게 받는다). JSON 칸(json·jsonb)만 풀어서 받는다.
 */

export type ReadResult = {
  /** 칸 이름, 결과 순서대로 (같은 이름이 둘일 수 있다) */
  fields: string[];
  rows: unknown[][];
};

/** 화면에 찍는 줄 수의 한도. 넘으면 앞부분만 찍고 전체 줄 수를 알린다. */
export const MAX_PRINTED_ROWS = 1000;

function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return "NULL";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function tableCell(value: unknown): string {
  return cellText(value)
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n");
}

/** 같은 칸 이름이 또 나오면 뒤에 _2, _3을 붙인다 (JSON 키가 겹치지 않게). */
export function uniqueFieldNames(fields: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return fields.map((field) => {
    const count = (seen.get(field) ?? 0) + 1;
    seen.set(field, count);
    return count === 1 ? field : `${field}_${count}`;
  });
}

function printedRows(result: ReadResult): unknown[][] {
  return result.rows.slice(0, MAX_PRINTED_ROWS);
}

function footer(result: ReadResult): string {
  const total = result.rows.length;
  return total > MAX_PRINTED_ROWS
    ? `(${total}줄 가운데 앞 ${MAX_PRINTED_ROWS}줄만 찍었습니다. 조건이나 LIMIT으로 줄여 주세요)`
    : `(${total}줄)`;
}

export function formatTable(result: ReadResult): string {
  if (result.fields.length === 0) {
    return footer(result);
  }
  const lines = [
    `| ${result.fields.map(tableCell).join(" | ")} |`,
    `|${result.fields.map(() => "---").join("|")}|`,
    ...printedRows(result).map(
      (row) => `| ${row.map(tableCell).join(" | ")} |`,
    ),
  ];
  return `${lines.join("\n")}\n${footer(result)}`;
}

export function formatJson(result: ReadResult): string {
  const names = uniqueFieldNames(result.fields);
  const objects = printedRows(result).map((row) =>
    Object.fromEntries(names.map((name, index) => [name, row[index] ?? null])),
  );
  return JSON.stringify(
    {
      rowCount: result.rows.length,
      truncated: result.rows.length > MAX_PRINTED_ROWS,
      rows: objects,
    },
    null,
    2,
  );
}
