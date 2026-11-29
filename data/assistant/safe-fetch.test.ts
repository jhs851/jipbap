import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  type FetchPageOptions,
  fetchPage,
  isPublicAddress,
  MAX_REDIRECTS,
} from "./safe-fetch.ts";

// B2-33 4·10번: 링크 읽기 보안. 이 PC에 시험 서버를 띄우고, 이름 풀기는 바꿔 끼운다 (바깥 인터넷에 나가지 않는다).
// 시험 서버(127.0.0.1)는 막힌 주소라서, 성공을 보는 테스트만 allowForTest로 그 포트를 열어 준다.

type Handler = (
  request: http.IncomingMessage,
  response: http.ServerResponse,
) => void;

let server: http.Server;
let port = 0;
let hits: string[] = [];
let handler: Handler = (_request, response) => response.end("ok");

beforeAll(async () => {
  server = http.createServer((request, response) => {
    hits.push(request.url ?? "");
    handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

afterEach(() => {
  hits = [];
  handler = (_request, response) => response.end("ok");
  vi.restoreAllMocks();
});

/** 시험 서버만 공개 주소처럼 다루는 옵션. 이름은 모두 127.0.0.1로 푼다. */
function testServer(extra: FetchPageOptions = {}): FetchPageOptions {
  return {
    resolve: async () => [{ address: "127.0.0.1", family: 4 }],
    allowForTest: (address, targetPort) =>
      address === "127.0.0.1" && targetPort === port,
    ...extra,
  };
}

const local = (path = "/") => `http://recipe.test:${port}${path}`;

describe("B2-33 4번: 막는 주소 (IANA 특수 용도 주소)", () => {
  it.each([
    "127.0.0.1",
    "127.255.255.254",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "192.0.2.10",
    "::1",
    "::",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::7f00:1",
    "2002:7f00:1::1",
    "2001:db8::1",
  ])("%s는 공개 주소가 아니다", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111"])(
    "%s는 공개 주소다",
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );

  it.each([
    ["http://localhost/", "blocked_address"],
    ["http://127.0.0.1/", "blocked_address"],
    ["http://10.0.0.1/", "blocked_address"],
    ["http://172.16.0.1/", "blocked_address"],
    ["http://192.168.0.1/", "blocked_address"],
    ["http://169.254.169.254/latest/meta-data/", "blocked_address"],
    ["http://[::1]/", "blocked_address"],
    ["http://[::ffff:127.0.0.1]/", "blocked_address"],
    ["http://2130706433/", "blocked_address"], // 127.0.0.1을 숫자 하나로 쓴 것
    ["http://0x7f.1/", "blocked_address"],
    ["file:///etc/passwd", "invalid_url"],
    ["ftp://example.com/recipe.txt", "invalid_url"],
    ["javascript:alert(1)", "invalid_url"],
    ["http://user:pass@example.com/", "invalid_url"],
    ["레시피 주소", "invalid_url"],
  ])("%s → %s이고 요청을 보내지 않는다", async (url, reason) => {
    const sent = vi.spyOn(http, "request");
    const sentTls = vi.spyOn(https, "request");

    // 이름 풀기는 진짜 DNS 대신: localhost만 127.0.0.1로
    const result = await fetchPage(url, {
      resolve: async (name) =>
        name === "localhost" ? [{ address: "127.0.0.1", family: 4 }] : [],
    });

    expect(result).toEqual({ ok: false, reason });
    expect(sent).not.toHaveBeenCalled();
    expect(sentTls).not.toHaveBeenCalled();
  });

  it("공개 주소처럼 보이는 이름이 127.0.0.1로 풀리면 막고, 그 주소(이 PC의 시험 서버)에 요청이 가지 않는다", async () => {
    const result = await fetchPage(`http://recipes.example.com:${port}/`, {
      resolve: async () => [{ address: "127.0.0.1", family: 4 }],
    });

    expect(result).toEqual({ ok: false, reason: "blocked_address" });
    expect(hits).toEqual([]);
  });

  it("이름이 공개 IP와 내부 IP 둘로 풀리면(DNS rebinding을 노리는 이름) 막는다: 풀린 IP 전부가 공개여야 간다", async () => {
    const sent = vi.spyOn(http, "request");
    const result = await fetchPage("http://mixed.example.com/", {
      resolve: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
    });

    expect(result).toEqual({ ok: false, reason: "blocked_address" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("검사한 IP로 연결한다: 시스템 DNS가 모르는 이름도 검사 때 푼 IP(시험 서버)로 간다 (연결할 때 다시 풀지 않는다)", async () => {
    handler = (_request, response) => {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end("<p>닭갈비</p>");
    };

    const result = await fetchPage(local("/pinned"), testServer());

    expect(result).toMatchObject({ ok: true, body: "<p>닭갈비</p>" });
    expect(hits).toEqual(["/pinned"]);
  });

  it("공개 주소라도 기본 포트(80·443)가 아니면 invalid_url이고 요청을 보내지 않는다", async () => {
    const sent = vi.spyOn(http, "request");
    const result = await fetchPage("http://example.com:8080/", {
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    });

    expect(result).toEqual({ ok: false, reason: "invalid_url" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("이름을 풀 수 없으면 blocked_address (요청 없음)", async () => {
    const result = await fetchPage("http://nowhere.example/", {
      resolve: async () => {
        throw new Error("ENOTFOUND");
      },
    });
    expect(result).toEqual({ ok: false, reason: "blocked_address" });
  });
});

describe("B2-33 4번: 넘겨주기(redirect)", () => {
  it.each([
    "http://169.254.169.254/latest/meta-data/",
    "http://127.0.0.1:22/",
    "http://[::1]/",
    "file:///etc/passwd",
  ])(
    "공개 페이지(시험 서버)가 %s로 넘겨주면 막고, 그 주소로는 요청하지 않는다",
    async (target) => {
      handler = (_request, response) => {
        response.statusCode = 302;
        response.setHeader("Location", target);
        response.end();
      };
      const sent = vi.spyOn(http, "request");

      const result = await fetchPage(local("/go"), testServer());

      expect(result.ok).toBe(false);
      expect(["blocked_address", "invalid_url"]).toContain(
        result.ok ? "" : result.reason,
      );
      // 첫 페이지 한 번만 요청했다
      expect(sent).toHaveBeenCalledTimes(1);
      expect(hits).toEqual(["/go"]);
    },
  );

  it(`넘겨주기는 ${MAX_REDIRECTS}번까지 따라가고, 넘으면 too_many_redirects`, async () => {
    handler = (request, response) => {
      const step = Number((request.url ?? "/0").slice(1));
      if (step >= 10) {
        response.setHeader("Content-Type", "text/plain");
        response.end("끝");
        return;
      }
      response.statusCode = 301;
      response.setHeader("Location", `/${step + 1}`);
      response.end();
    };

    expect(await fetchPage(local("/7"), testServer())).toMatchObject({
      ok: true,
      body: "끝",
    });
    hits = [];
    expect(await fetchPage(local("/0"), testServer())).toEqual({
      ok: false,
      reason: "too_many_redirects",
    });
    expect(hits).toHaveLength(MAX_REDIRECTS + 1);
  });
});

describe("B2-33 3·10번: 읽지 못하는 링크, 크기·형식·시간", () => {
  it.each([
    [401, "로그인이 필요한 페이지"],
    [403, "접근 거부"],
    [404, "없는 페이지"],
    [500, "서버 오류"],
  ])("%d (%s) → link_unreadable", async (status) => {
    handler = (_request, response) => {
      response.statusCode = status;
      response.end("no");
    };
    expect(await fetchPage(local(), testServer())).toEqual({
      ok: false,
      reason: "link_unreadable",
    });
  });

  it.each(["application/pdf", "image/png", "application/octet-stream", ""])(
    "형식 %j → unsupported_content",
    async (type) => {
      handler = (_request, response) => {
        if (type !== "") response.setHeader("Content-Type", type);
        response.end("%PDF-1.4");
      };
      expect(await fetchPage(local(), testServer())).toEqual({
        ok: false,
        reason: "unsupported_content",
      });
    },
  );

  it("크기 상한 바로 아래·같음은 읽고, 1바이트 넘으면 too_large (Content-Length가 없어도)", async () => {
    const limit = 1_000;
    const serve = (size: number) => {
      handler = (_request, response) => {
        response.setHeader("Content-Type", "text/plain");
        response.write("a".repeat(size));
        response.end();
      };
    };
    serve(limit - 1);
    expect(
      await fetchPage(local(), testServer({ maxBytes: limit })),
    ).toMatchObject({ ok: true });
    serve(limit);
    expect(
      await fetchPage(local(), testServer({ maxBytes: limit })),
    ).toMatchObject({ ok: true });
    serve(limit + 1);
    expect(await fetchPage(local(), testServer({ maxBytes: limit }))).toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("압축을 풀면 상한을 넘는 본문(작게 압축된 큰 글)도 too_large다", async () => {
    const bomb = gzipSync(Buffer.from("a".repeat(50_000)));
    handler = (_request, response) => {
      response.setHeader("Content-Type", "text/html");
      response.setHeader("Content-Encoding", "gzip");
      response.end(bomb);
    };
    expect(bomb.length).toBeLessThan(1_000);
    expect(await fetchPage(local(), testServer({ maxBytes: 10_000 }))).toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("gzip 본문은 풀어서 돌려준다. charset을 따른다", async () => {
    handler = (_request, response) => {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.setHeader("Content-Encoding", "gzip");
      response.end(gzipSync(Buffer.from("<h1>제육볶음</h1>")));
    };
    expect(await fetchPage(local(), testServer())).toMatchObject({
      ok: true,
      body: "<h1>제육볶음</h1>",
    });
  });

  it("응답이 없으면 정한 시간 안에 timeout으로 끝난다", async () => {
    handler = () => {
      // 아무것도 보내지 않는다
    };
    const started = Date.now();
    expect(await fetchPage(local(), testServer({ timeoutMs: 300 }))).toEqual({
      ok: false,
      reason: "timeout",
    });
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});
