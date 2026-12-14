/**
 * 개발용 관리자 비밀번호 파일 (B3-56 2번). 저장소 밖 `~/jipbap-dev/dev-admin.json`(폴더 0700, 파일 0600)에만 둔다.
 * 같은 폴더의 개발 시험 계정 파일(`test-account.json`, api-v3 8.16)과 같은 모양이다: 이메일과 비밀번호만, 세션은 남기지 않는다.
 *
 * - 명령은 비밀번호를 화면·로그에 내지 않는다. 심바는 `pnpm dev-admin copy`로 클립보드에 받아 비밀번호 관리자에 넣는다.
 * - 권한이 넓거나(그룹·다른 사람이 읽을 수 있음) 실제 경로가 저장소 안이면 읽지도 쓰지도 않는다.
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  isInside,
  realPathOf,
  repositoryRoot,
} from "../assistant-log/local-files.ts";

export function devAdminFolder(home = homedir()): string {
  return join(home, "jipbap-dev");
}

export function devAdminPasswordPath(home = homedir()): string {
  return join(devAdminFolder(home), "dev-admin.json");
}

const PasswordFile = z
  .object({
    purpose: z.string(),
    email: z.string(),
    password: z.string().min(8),
    createdAt: z.string(),
  })
  .strict();

export type DevAdminPasswordFile = z.infer<typeof PasswordFile>;

function assertOutsideRepository(path: string, repo: string): void {
  if (isInside(realPathOf(path), repo)) {
    throw new Error(
      "비밀번호 파일 자리가 저장소 안입니다. 저장소 밖에만 둡니다. 아무것도 바꾸지 않았습니다.",
    );
  }
}

/** 파일이 없으면 null. 있으면 권한(0600, 폴더 0700)과 모양을 확인하고 읽는다. */
export function readDevAdminPasswordFile(
  home = homedir(),
  repo = repositoryRoot(),
): DevAdminPasswordFile | null {
  const path = devAdminPasswordPath(home);
  assertOutsideRepository(path, repo);
  if (!existsSync(path)) return null;
  const folderMode = statSync(devAdminFolder(home)).mode & 0o777;
  const fileMode = statSync(path).mode & 0o777;
  if ((folderMode & 0o077) !== 0 || (fileMode & 0o077) !== 0) {
    throw new Error(
      `${path}(또는 그 폴더)를 나 말고도 읽을 수 있습니다. chmod 700 ${devAdminFolder(home)} && chmod 600 ${path} 뒤 다시 실행해 주세요.`,
    );
  }
  const parsed = PasswordFile.safeParse(
    JSON.parse(readFileSync(path, "utf8")) as unknown,
  );
  if (!parsed.success) {
    throw new Error(
      `${path}의 모양이 다릅니다. 이 명령이 만든 파일이 아니면 옮기고 다시 실행해 주세요.`,
    );
  }
  return parsed.data;
}

/** 폴더 0700, 파일 0600으로 쓴다(이미 있으면 덮어쓴다). */
export function writeDevAdminPasswordFile(
  content: DevAdminPasswordFile,
  home = homedir(),
  repo = repositoryRoot(),
): string {
  const folder = devAdminFolder(home);
  const path = devAdminPasswordPath(home);
  assertOutsideRepository(path, repo);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`, {
    mode: 0o600,
  });
  chmodSync(path, 0o600);
  return path;
}
