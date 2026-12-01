/**
 * 처리방침 페이지(F3-12)용 아주 작은 마크다운 읽기. 순수 함수다.
 *
 * `docs/privacy-policy.md`의 "게시하는 본문"이 쓰는 것만 다룬다: 제목(`#`·`##`·`###`), 문단, `- ` 목록, 표, `**굵게**`.
 * 그 밖의 문법(링크, 코드, 인용, 번호 목록, 들여쓴 목록 등)이 나오면 **오류를 던진다.** 그대로 글자로 게시되거나
 * 모양이 깨진 채 나가지 않게, 빌드에서 멈추게 한다. 마크다운 라이브러리는 쓰지 않는다 (2026-12-01 리더십 지시).
 * 결과는 화면이 그릴 블록 목록이다. HTML 문자열을 만들지 않는다 (React가 글자를 그대로 그린다).
 */

export type Inline = { text: string; bold: boolean };

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; inlines: Inline[] }
  | { kind: "paragraph"; inlines: Inline[] }
  | { kind: "list"; items: Inline[][] }
  | { kind: "table"; header: Inline[][]; rows: Inline[][][] };

/** `**굵게**`만 읽는다. 짝이 맞지 않는 `**`는 오류다. */
export function parseInlines(text: string): Inline[] {
  const parts = text.split("**");
  if (parts.length % 2 === 0) {
    throw new Error(`굵은 글자 표시(**)의 짝이 맞지 않는다: ${text}`);
  }
  return parts
    .map((part, index) => ({ text: part, bold: index % 2 === 1 }))
    .filter((inline) => inline.text !== "");
}

const UNSUPPORTED: readonly { pattern: RegExp; name: string }[] = [
  { pattern: /`/, name: "코드(`)" },
  { pattern: /\[[^\]]*\]\(/, name: "링크([…](…))" },
  { pattern: /^\s*>/, name: "인용(>)" },
  { pattern: /^\s*\d+\.\s/, name: "번호 목록" },
  { pattern: /^\s+[-*]\s/, name: "들여쓴 목록" },
  { pattern: /^\s*\*\s/, name: "* 목록" },
  { pattern: /^#{4,}\s/, name: "4단계 이상 제목" },
  { pattern: /^\s*(---|\*\*\*)\s*$/, name: "가로줄" },
  { pattern: /</, name: "HTML(<)" },
];

function assertSupported(line: string): void {
  for (const { pattern, name } of UNSUPPORTED) {
    if (pattern.test(line)) {
      throw new Error(
        `처리방침 본문에 다루지 않는 마크다운이 있다 (${name}): ${line}`,
      );
    }
  }
}

function tableCells(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
    throw new Error(`표 줄은 |로 시작하고 끝나야 한다: ${line}`);
  }
  return trimmed
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

function isTableDivider(line: string): boolean {
  return /^\|(\s*:?-{3,}:?\s*\|)+$/.test(line.trim());
}

export function parseMarkdown(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      index += 1;
      continue;
    }
    assertSupported(line);

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        kind: "heading",
        level: (heading[1] ?? "#").length as 1 | 2 | 3,
        inlines: parseInlines((heading[2] ?? "").trim()),
      });
      index += 1;
      continue;
    }

    if (line.startsWith("- ")) {
      const items: Inline[][] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith("- ")) {
        const item = lines[index] ?? "";
        assertSupported(item);
        items.push(parseInlines(item.slice(2).trim()));
        index += 1;
      }
      blocks.push({ kind: "list", items });
      continue;
    }

    if (line.trim().startsWith("|")) {
      const header = tableCells(line);
      const divider = lines[index + 1] ?? "";
      if (!isTableDivider(divider)) {
        throw new Error(`표의 두 번째 줄은 구분선(|---|)이어야 한다: ${line}`);
      }
      index += 2;
      const rows: Inline[][][] = [];
      while (
        index < lines.length &&
        (lines[index] ?? "").trim().startsWith("|")
      ) {
        const rowLine = lines[index] ?? "";
        assertSupported(rowLine);
        const cells = tableCells(rowLine);
        if (cells.length !== header.length) {
          throw new Error(
            `표 칸 수가 머리(${header.length})와 다르다 (${cells.length}): ${rowLine}`,
          );
        }
        rows.push(cells.map(parseInlines));
        index += 1;
      }
      blocks.push({ kind: "table", header: header.map(parseInlines), rows });
      continue;
    }

    // 문단: 빈 줄이나 다른 블록이 나올 때까지 이어진 줄을 한 문단으로 (줄바꿈은 띄어쓰기로)
    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (
        current.trim() === "" ||
        /^#{1,3}\s/.test(current) ||
        current.startsWith("- ") ||
        current.trim().startsWith("|")
      ) {
        break;
      }
      assertSupported(current);
      paragraph.push(current.trim());
      index += 1;
    }
    blocks.push({
      kind: "paragraph",
      inlines: parseInlines(paragraph.join(" ")),
    });
  }
  return blocks;
}
