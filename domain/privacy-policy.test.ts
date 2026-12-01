import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TERMS_VERSION } from "./account.ts";
import {
  findBlanks,
  publishedBody,
  readPrivacyPolicy,
} from "./privacy-policy.ts";
import { parseMarkdown } from "./simple-markdown.ts";

// F3-12 처리방침 게시: docs/privacy-policy.md의 "게시하는 본문"만, 빈칸(〔 〕)이 남으면 게시하지 않는다.

const DOCUMENT = readFileSync(
  join(process.cwd(), "docs/privacy-policy.md"),
  "utf8",
);

const sample = (body: string) =>
  `# 관리 메모\n\n| 빈칸 | 누가 |\n|---|---|\n| 〔문의 이메일〕 | 심바 |\n\n---\n\n## 게시하는 본문\n\n${body}`;

describe("게시할 부분 고르기", () => {
  it("'## 게시하는 본문' 아래만 고른다. 위의 문서 관리 부분(빈칸 표)은 게시하지 않는다", () => {
    const body = publishedBody(sample("# 방침\n\n본문"));
    expect(body).toContain("# 방침");
    expect(body).not.toContain("관리 메모");
    expect(readPrivacyPolicy(sample("# 방침\n\n본문"))).toEqual({
      ok: true,
      blocks: [
        { kind: "heading", level: 1, inlines: [{ text: "방침", bold: false }] },
        { kind: "paragraph", inlines: [{ text: "본문", bold: false }] },
      ],
    });
  });

  it("본문에 빈칸이 하나라도 있으면 게시하지 않는다 (페이지 404)", () => {
    expect(readPrivacyPolicy(sample("연락처: 〔문의 이메일〕"))).toEqual({
      ok: false,
      reason: "blanks_left",
      blanks: ["〔문의 이메일〕"],
    });
  });

  it("'게시하는 본문' 줄이 없으면 게시하지 않는다", () => {
    expect(readPrivacyPolicy("# 다른 문서")).toEqual({
      ok: false,
      reason: "no_published_body",
    });
  });
});

describe("지금의 docs/privacy-policy.md", () => {
  const body = publishedBody(DOCUMENT);

  it("게시하는 본문이 있고, 이 변환기가 다루는 문법만 쓴다 (빈칸을 채워도 빌드가 깨지지 않는다)", () => {
    expect(body).not.toBeNull();
    expect(() => parseMarkdown(body ?? "")).not.toThrow();
  });

  it("빈칸이 남아 있는 동안은 게시되지 않는다 (빈칸을 다 채우면 이 테스트를 바꾼다)", () => {
    const blanks = findBlanks(body ?? "");
    expect(readPrivacyPolicy(DOCUMENT)).toEqual(
      blanks.length > 0
        ? { ok: false, reason: "blanks_left", blanks }
        : expect.objectContaining({ ok: true }),
    );
  });

  it("본문 끝의 시행일 버전이 서버의 동의 버전(TERMS_VERSION)과 같다 (F3-12 4번 시행일이 보임)", () => {
    expect(body).toContain(`(버전 ${TERMS_VERSION})`);
  });
});
