/**
 * 터미널에서 한 줄을 입력받는다. 운영용 DB 준비(`pnpm db:prod:setup`)만 쓴다.
 *
 * 비밀 값(주소, 비밀번호)은 입력하는 글자를 화면에 보이지 않게 받는다. 그래서 값이 파일에도,
 * 셸 기록에도, 화면 스크롤에도 남지 않는다.
 * 사람이 직접 치는 터미널(TTY)이 아니면 받지 않는다. 다른 프로그램이 값을 흘려 넣어 운영 DB에 쓰는 길을 막는다.
 */
import { createInterface } from "node:readline/promises";

export class NotInteractiveError extends Error {
  override name = "NotInteractiveError";
}

export function assertInteractive(): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new NotInteractiveError(
      "이 명령은 터미널에서 사람이 직접 실행해야 합니다. 입력을 다른 프로그램에서 흘려 넣을 수 없습니다.",
    );
  }
}

/** 보이게 한 줄을 받는다. 비밀이 아닌 확인 답에만 쓴다. */
export async function askVisible(question: string): Promise<string> {
  assertInteractive();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

/** 입력한 글자를 화면에 보이지 않게 한 줄을 받는다. Ctrl+C를 누르면 멈춘다. */
export async function askHidden(question: string): Promise<string> {
  assertInteractive();
  const stdin = process.stdin;
  process.stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");

  return new Promise<string>((resolvePromise, rejectPromise) => {
    let value = "";
    const finish = (error: Error | null) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write("\n");
      if (error === null) {
        resolvePromise(value.trim());
      } else {
        rejectPromise(error);
      }
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          finish(null);
          return;
        }
        if (char === "\u0003") {
          finish(
            new Error(
              "입력을 멈췄습니다 (Ctrl+C). 아무것도 바꾸지 않았습니다.",
            ),
          );
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = [...value].slice(0, -1).join("");
          continue;
        }
        value += char;
      }
    };
    stdin.on("data", onData);
  });
}
