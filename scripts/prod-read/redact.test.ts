import { describe, expect, it } from "vitest";
import { redactConnection } from "./redact.ts";

const URL_TEXT =
  "postgresql://assistant_log_reader.abcdefghij:s3cretPassw0rd_xyz@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres";

describe("redactConnection", () => {
  it("호스트·역할 이름·비밀번호·프로젝트 ref를 가린다", () => {
    const message =
      'password authentication failed for user "assistant_log_reader.abcdefghij" at aws-0-ap-northeast-2.pooler.supabase.com (s3cretPassw0rd_xyz), project abcdefghij';
    const out = redactConnection(message, URL_TEXT);
    expect(out).not.toContain("abcdefghij");
    expect(out).not.toContain("pooler.supabase.com");
    expect(out).not.toContain("s3cretPassw0rd_xyz");
    expect(out).toContain("[가림]");
  });

  it("접속 값이 없는 글은 그대로 둔다", () => {
    expect(
      redactConnection('relation "x" does not exist (42P01)', URL_TEXT),
    ).toBe('relation "x" does not exist (42P01)');
  });

  it("주소 모양이 틀리면 원문 대신 안내만 돌려준다", () => {
    expect(redactConnection("anything", "not a url")).toBe(
      "접속 값 파일의 주소 모양이 다릅니다.",
    );
  });
});
