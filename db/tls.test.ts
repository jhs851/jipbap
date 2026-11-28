import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CA_CERTIFICATE_PATH,
  CaCertificateError,
  readTlsOptions,
} from "./tls.ts";

// 실제 인증서가 아니다. 파일 모양만 흉내 낸 값이다.
const FAKE_PEM =
  "-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n";

function writeTempFile(content: string): string {
  const folder = mkdtempSync(join(tmpdir(), "jipbap-tls-"));
  const path = join(folder, "ca.crt");
  writeFileSync(path, content);
  return path;
}

describe("readTlsOptions (DB 접속의 인증서 검증)", () => {
  it("인증서 파일이 있으면 그 내용을 CA로 쓰고 검증을 켠다", () => {
    const options = readTlsOptions(writeTempFile(FAKE_PEM));

    expect(options).toEqual({ ca: FAKE_PEM, rejectUnauthorized: true });
  });

  it("인증서 파일이 없으면 어디에 무엇을 두어야 하는지 알려 주며 실패한다", () => {
    const missing = join(tmpdir(), "jipbap-tls-없는-파일.crt");

    expect(() => readTlsOptions(missing)).toThrow(CaCertificateError);
    expect(() => readTlsOptions(missing)).toThrow(CA_CERTIFICATE_PATH);
    expect(() => readTlsOptions(missing)).toThrow("SSL Configuration");
  });

  it("인증서 모양이 아닌 파일이면 실패한다", () => {
    const path = writeTempFile("<html>로그인이 필요합니다</html>");

    expect(() => readTlsOptions(path)).toThrow(CaCertificateError);
    expect(() => readTlsOptions(path)).toThrow("인증서 파일 모양이 아닙니다");
  });

  it("검증을 끄는 값은 타입에도 결과에도 없다", () => {
    const options = readTlsOptions(writeTempFile(FAKE_PEM));

    expect(Object.keys(options).sort()).toEqual(["ca", "rejectUnauthorized"]);
    expect(options.rejectUnauthorized).toBe(true);
  });
});
