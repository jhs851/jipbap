import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CA_CERTIFICATE_PATH,
  CaCertificateError,
  readTlsOptions,
  toTlsOptions,
} from "./tls.ts";

// 실제 인증서가 아니다. 파일 모양만 흉내 낸 값이다.
const FAKE_PEM =
  "-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n";

describe("toTlsOptions (DB 접속의 인증서 검증)", () => {
  it("인증서 내용이 있으면 그 내용을 CA로 쓰고 검증을 켠다", () => {
    expect(toTlsOptions(FAKE_PEM)).toEqual({
      ca: FAKE_PEM,
      rejectUnauthorized: true,
    });
  });

  it("인증서 파일이 없으면 어디에 무엇을 두어야 하는지 알려 주며 실패한다", () => {
    expect(() => toTlsOptions(null)).toThrow(CaCertificateError);
    expect(() => toTlsOptions(null)).toThrow(CA_CERTIFICATE_PATH);
    expect(() => toTlsOptions(null)).toThrow("SSL Configuration");
  });

  it("인증서 모양이 아닌 내용이면 실패한다", () => {
    const html = "<html>로그인이 필요합니다</html>";

    expect(() => toTlsOptions(html)).toThrow(CaCertificateError);
    expect(() => toTlsOptions(html)).toThrow("인증서 파일 모양이 아닙니다");
  });

  it("검증을 끄는 값은 타입에도 결과에도 없다", () => {
    const options = toTlsOptions(FAKE_PEM);

    expect(Object.keys(options).sort()).toEqual(["ca", "rejectUnauthorized"]);
    expect(options.rejectUnauthorized).toBe(true);
  });
});

describe("readTlsOptions (저장소의 인증서 파일)", () => {
  it("저장소 맨 위에서 실행하면 CA_CERTIFICATE_PATH의 파일을 읽는다", () => {
    // 읽는 경로는 tls.ts 안에 글자 그대로 적혀 있다 (빌드가 그 파일만 묶음에 넣게 하려고).
    // 그 글자와 CA_CERTIFICATE_PATH가 어긋나지 않았는지 여기서 확인한다.
    const expected = readFileSync(
      resolve(process.cwd(), CA_CERTIFICATE_PATH),
      "utf8",
    );

    expect(readTlsOptions()).toEqual({
      ca: expected,
      rejectUnauthorized: true,
    });
  });
});
