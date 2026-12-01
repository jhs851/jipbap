import { describe, expect, it } from "vitest";
import { parseInlines, parseMarkdown } from "./simple-markdown.ts";

// 처리방침 페이지(F3-12)의 작은 마크다운 읽기: 본문이 쓰는 제목·문단·목록·표·굵게만, 나머지는 오류로 멈춘다.

describe("글자 안의 굵게", () => {
  it("**…**만 굵게로 나눈다", () => {
    expect(parseInlines("앞 **굵게** 뒤")).toEqual([
      { text: "앞 ", bold: false },
      { text: "굵게", bold: true },
      { text: " 뒤", bold: false },
    ]);
  });

  it("짝이 맞지 않는 **는 오류다", () => {
    expect(() => parseInlines("앞 **굵게 뒤")).toThrow("짝이 맞지 않는다");
  });
});

describe("블록", () => {
  it("제목·문단·목록·표를 읽는다", () => {
    const blocks = parseMarkdown(`# 제목

첫 문단
이어진 줄

### 1. 소제목

- 하나 **굵게**
- 둘

| 가 | 나 |
|---|---|
| 1 | **2** |
| 3 | 4 |
`);
    expect(blocks).toEqual([
      { kind: "heading", level: 1, inlines: [{ text: "제목", bold: false }] },
      {
        kind: "paragraph",
        inlines: [{ text: "첫 문단 이어진 줄", bold: false }],
      },
      {
        kind: "heading",
        level: 3,
        inlines: [{ text: "1. 소제목", bold: false }],
      },
      {
        kind: "list",
        items: [
          [
            { text: "하나 ", bold: false },
            { text: "굵게", bold: true },
          ],
          [{ text: "둘", bold: false }],
        ],
      },
      {
        kind: "table",
        header: [[{ text: "가", bold: false }], [{ text: "나", bold: false }]],
        rows: [
          [[{ text: "1", bold: false }], [{ text: "2", bold: true }]],
          [[{ text: "3", bold: false }], [{ text: "4", bold: false }]],
        ],
      },
    ]);
  });

  it.each([
    ["링크", "[주소](https://example.com)"],
    ["코드", "이건 `코드`"],
    ["인용", "> 인용"],
    ["번호 목록", "1. 첫째"],
    ["들여쓴 목록", "- 위\n  - 아래"],
    ["HTML", "<b>굵게</b>"],
    ["가로줄", "---"],
    ["4단계 제목", "#### 작은 제목"],
  ])("다루지 않는 문법(%s)은 오류로 멈춘다", (_name, markdown) => {
    expect(() => parseMarkdown(markdown)).toThrow();
  });

  it("표 칸 수가 머리와 다르면 오류다", () => {
    expect(() => parseMarkdown("| 가 | 나 |\n|---|---|\n| 1 |")).toThrow(
      "칸 수",
    );
  });

  it("표 머리 다음에 구분선이 없으면 오류다", () => {
    expect(() => parseMarkdown("| 가 | 나 |\n| 1 | 2 |")).toThrow("구분선");
  });
});
