import { describe, expect, it } from "vitest";
import {
  formatJson,
  formatTable,
  MAX_PRINTED_ROWS,
  uniqueFieldNames,
} from "./format.ts";

describe("formatTable", () => {
  it("Markdown 표 모양으로 찍고 줄 수를 붙인다. NULL·JSON·줄바꿈·| 를 알아볼 수 있게 바꾼다", () => {
    expect(
      formatTable({
        fields: ["name", "kcal", "steps", "meta"],
        rows: [
          ["닭가슴살 | 샐러드", "420", null, { a: 1 }],
          ["두부\n조림", "350.50", "1. 썬다", [1, 2]],
        ],
      }),
    ).toBe(
      [
        "| name | kcal | steps | meta |",
        "|---|---|---|---|",
        '| 닭가슴살 \\| 샐러드 | 420 | NULL | {"a":1} |',
        "| 두부\\n조림 | 350.50 | 1. 썬다 | [1,2] |",
        "(2줄)",
      ].join("\n"),
    );
  });

  it("줄이 없으면 머리와 (0줄)만 찍는다", () => {
    expect(formatTable({ fields: ["a"], rows: [] })).toBe(
      "| a |\n|---|\n(0줄)",
    );
  });

  it("한도를 넘으면 앞부분만 찍고 알린다", () => {
    const rows = Array.from({ length: MAX_PRINTED_ROWS + 5 }, (_, i) => [i]);
    const text = formatTable({ fields: ["n"], rows });
    expect(text.split("\n")).toHaveLength(MAX_PRINTED_ROWS + 3);
    expect(text).toContain(
      `${MAX_PRINTED_ROWS + 5}줄 가운데 앞 ${MAX_PRINTED_ROWS}줄만`,
    );
  });
});

describe("formatJson", () => {
  it("칸 이름으로 묶고, 같은 이름은 _2를 붙인다", () => {
    expect(
      JSON.parse(
        formatJson({ fields: ["id", "id", "d"], rows: [[1, 2, "2027-01-04"]] }),
      ),
    ).toEqual({
      rowCount: 1,
      truncated: false,
      rows: [{ id: 1, id_2: 2, d: "2027-01-04" }],
    });
  });

  it("uniqueFieldNames", () => {
    expect(uniqueFieldNames(["a", "b", "a", "a"])).toEqual([
      "a",
      "b",
      "a_2",
      "a_3",
    ]);
  });
});
