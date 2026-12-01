/**
 * 처리방침 문서(`docs/privacy-policy.md`, PO3-01)에서 게시할 부분을 고른다 (F3-12). 순수 함수다.
 *
 * - 게시하는 것은 `## 게시하는 본문` 줄 **아래**뿐이다. 그 위의 "문서 관리"(빈칸 표, 근거, 메모)는 게시하지 않는다.
 * - 본문에 `〔…〕` 빈칸이 하나라도 남아 있으면 게시하지 않는다 (페이지가 404). 빈칸 상태로 나가지 않게 하는 장치다.
 */
import { type Block, parseMarkdown } from "./simple-markdown.ts";

export const PUBLISHED_BODY_HEADING = "## 게시하는 본문";

export type PrivacyPolicy =
  | { ok: true; blocks: Block[] }
  | { ok: false; reason: "no_published_body" }
  | { ok: false; reason: "blanks_left"; blanks: string[] };

/** `## 게시하는 본문` 줄 아래 글. 그 줄이 없으면 null. */
export function publishedBody(document: string): string | null {
  const lines = document.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((line) => line.trim() === PUBLISHED_BODY_HEADING);
  if (at < 0) return null;
  return lines.slice(at + 1).join("\n");
}

/** 본문에 남은 빈칸 (`〔…〕`), 나온 순서대로. */
export function findBlanks(body: string): string[] {
  return body.match(/〔[^〕]*〕/g) ?? [];
}

export function readPrivacyPolicy(document: string): PrivacyPolicy {
  const body = publishedBody(document);
  if (body === null) return { ok: false, reason: "no_published_body" };
  const blanks = findBlanks(body);
  if (blanks.length > 0) return { ok: false, reason: "blanks_left", blanks };
  return { ok: true, blocks: parseMarkdown(body) };
}
