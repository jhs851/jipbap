/**
 * 사용자 관리 API의 가짜 (docs/api-v3.md 3.2 `/api/admin/*`). installFakeServer 뒤에 설치하면 이 주소들만 여기서 받고
 * 나머지는 원래 가짜 서버로 넘긴다. 승인·거절하면 가짜 서버의 me.pendingApplicants도 맞춘다.
 */

import type {
  Applicant,
  ApprovedUser,
} from "../../../../domain/api-responses.ts";
import type { FakeServer } from "../../testing/fake-server";

export type AdminFake = {
  applicants: Applicant[];
  users: ApprovedUser[];
  /** 있으면 그 주소(메서드 + 경로 끝)를 오프라인처럼 실패시킨다. 예: "POST approve" */
  offline: string | null;
  /** 받은 쓰기 요청 */
  writes: string[];
  /** 임시 비밀번호로 줄 값 */
  temporaryPassword: string;
};

export const SIMBA: ApprovedUser = {
  userId: "u-simba",
  name: "심바",
  approvedAt: "2026-11-30T03:00:00.000Z",
  aiEnabled: true,
  autoCartEnabled: true,
  hasPassword: true,
  isSelf: true,
  aiThisMonth: { calls: 12, approxUsd: 0.34 },
};

export function applicant(
  userId: string,
  name: string,
  extra: Partial<Applicant> = {},
): Applicant {
  return {
    userId,
    name,
    email: `${userId}@example.com`,
    provider: "email",
    appliedAt: "2026-12-01T05:32:00.000Z",
    ...extra,
  };
}

export function createAdminFake(): AdminFake {
  return {
    applicants: [],
    users: [SIMBA],
    offline: null,
    writes: [],
    temporaryPassword: "ABCD-EFGH-JK",
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installAdminFake(fake: AdminFake, server: FakeServer): void {
  const previous = globalThis.fetch;
  const syncPending = () => {
    server.me = { ...server.me, pendingApplicants: fake.applicants.length };
  };
  syncPending();
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const path = url.pathname;
      if (!path.startsWith("/api/admin/")) return previous(input, init);
      const method = init?.method ?? "GET";
      server.calls.push(`${method} ${path}`);
      const last = path.split("/").at(-1) ?? "";
      if (fake.offline === `${method} ${last}`) {
        throw new TypeError("Network request failed");
      }
      if (method !== "GET") fake.writes.push(`${method} ${path}`);
      if (path === "/api/admin/applicants") {
        return json(200, { ok: true, view: fake.applicants });
      }
      if (path === "/api/admin/users") {
        return json(200, { ok: true, view: fake.users });
      }
      const decide = path.match(
        /^\/api\/admin\/applicants\/([^/]+)\/(approve|reject)$/,
      );
      if (decide !== null) {
        const [, userId, decision] = decide;
        const found = fake.applicants.find((a) => a.userId === userId);
        if (found === undefined) {
          return json(200, { ok: false, reason: "not_found" });
        }
        fake.applicants = fake.applicants.filter((a) => a.userId !== userId);
        if (decision === "approve") {
          fake.users = [
            ...fake.users,
            {
              userId: found.userId,
              name: found.name,
              approvedAt: "2026-12-02T01:00:00.000Z",
              aiEnabled: false,
              autoCartEnabled: false,
              hasPassword: found.provider === "email",
              isSelf: false,
              aiThisMonth: { calls: 0, approxUsd: 0 },
            },
          ];
        }
        syncPending();
        return json(200, { ok: true });
      }
      const features = path.match(/^\/api\/admin\/users\/([^/]+)\/features$/);
      if (features !== null) {
        // 한 번에 한 기능만 보낸다 (aiEnabled 또는 autoCartEnabled)
        const change = JSON.parse(String(init?.body)) as
          | { aiEnabled: boolean }
          | { autoCartEnabled: boolean };
        fake.users = fake.users.map((u) =>
          u.userId === features[1] ? { ...u, ...change } : u,
        );
        return json(200, { ok: true });
      }
      if (
        path.match(/^\/api\/admin\/users\/([^/]+)\/temporary-password$/) !==
        null
      ) {
        return json(200, {
          ok: true,
          temporaryPassword: fake.temporaryPassword,
        });
      }
      return json(404, { ok: false, reason: "unknown_endpoint" });
    },
  ) as typeof fetch;
}
