import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPrivacyPolicy } from "../../data/privacy-policy.ts";
import { PolicyBlocks } from "./policy-blocks.tsx";

/**
 * 개인정보 처리방침 (F3-12). 로그인 없이 열리는 정적 페이지다.
 * 본문은 `docs/privacy-policy.md`의 "게시하는 본문"을 빌드 때 읽어 그린다 (data/privacy-policy.ts).
 * 본문에 〔 〕 빈칸이 남아 있으면 404다 (빈칸 상태로 게시하지 않는다).
 * 검색 엔진 제외는 사이트 전체 규칙(layout의 robots, next.config.ts의 X-Robots-Tag)을 그대로 따른다.
 */
export const metadata: Metadata = {
  title: "개인정보 처리방침 · 집밥 플래너",
};

export default function PrivacyPolicyPage() {
  const policy = loadPrivacyPolicy();
  if (!policy.ok) notFound();
  return (
    <article className="pt-2 pb-16">
      <PolicyBlocks blocks={policy.blocks} />
    </article>
  );
}
