/**
 * E2E 테스트용 로컬 DB 서버. PGlite(Node 안에서 도는 Postgres)를 TCP 포트에 연결해,
 * 앱(`pg` 드라이버)이 진짜 Postgres 서버에 붙듯이 접속하게 한다 (T10, 심바 결정 2026-11-29).
 *
 * PGlite는 Postgres의 통신 규약(와이어 프로토콜) 메시지를 그대로 받아 처리하는 함수(execProtocolRaw)를 준다.
 * 이 파일은 소켓으로 들어온 메시지를 그 함수에 넘기고 답을 돌려보내는 일만 한다.
 *
 * - 127.0.0.1에서만 듣는다. 다른 컴퓨터에서는 접속할 수 없다. TLS는 없다 (PC 밖으로 나가지 않는 연결이다).
 * - 인증이 없다. 사용자 이름과 비밀번호는 무엇이든 받는다. 테스트 데이터만 들어 있는 DB다.
 * - PGlite는 세션이 하나뿐이다. 여러 소켓이 붙으면 트랜잭션 단위로 번갈아 쓴다
 *   (한 소켓이 트랜잭션을 끝낼 때까지 다른 소켓의 메시지는 기다린다). Supabase의 트랜잭션 모드 풀러와 같은 방식이다.
 * - 데이터는 메모리에만 있다. 서버를 끄면 사라진다.
 */
import { createServer, type Server, type Socket } from "node:net";
import type { PGlite } from "@electric-sql/pglite";
import { LOCAL_E2E_HOST } from "./local-target.ts";

const SSL_REQUEST_CODE = 80877103;
const GSS_REQUEST_CODE = 80877104;
const CANCEL_REQUEST_CODE = 80877102;

const QUERY = 0x51; // 'Q'
const SYNC = 0x53; // 'S'
const TERMINATE = 0x58; // 'X'
const READY_FOR_QUERY = 0x5a; // 'Z'
const IDLE = 0x49; // 'I'

function message(type: string, body: Buffer): Buffer {
  const header = Buffer.alloc(5);
  header.write(type, 0, "latin1");
  header.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([header, body]);
}

function parameterStatus(name: string, value: string): Buffer {
  return message("S", Buffer.from(`${name}\0${value}\0`, "utf8"));
}

/** 접속 직후 클라이언트에게 보내는 인사: 인증 통과, 서버 설정 몇 가지, 질의 받을 준비 됨. */
const GREETING = Buffer.concat([
  message("R", Buffer.from([0, 0, 0, 0])),
  parameterStatus("client_encoding", "UTF8"),
  parameterStatus("server_encoding", "UTF8"),
  parameterStatus("DateStyle", "ISO, MDY"),
  parameterStatus("integer_datetimes", "on"),
  parameterStatus("standard_conforming_strings", "on"),
  message("Z", Buffer.from("I", "latin1")),
]);

const ROLLBACK = message("Q", Buffer.from("rollback\0", "utf8"));

/** 답의 끝이 "준비 됨, 트랜잭션 밖"인지. 아니면 그 소켓이 트랜잭션을 쥐고 있는 중이다. */
function endsIdle(response: Uint8Array): boolean {
  const end = response.length;
  return (
    end >= 6 &&
    response[end - 6] === READY_FOR_QUERY &&
    response[end - 1] === IDLE
  );
}

export type LocalE2eServer = {
  port: number;
  close: () => Promise<void>;
};

export async function startLocalE2eServer(
  db: PGlite,
  port: number,
): Promise<LocalE2eServer> {
  // PGlite가 다 뜨기 전에 메시지를 넘기면 오류가 난다.
  await db.waitReady;

  /** 지금 세션을 쥔 소켓. 트랜잭션이 끝나면 null이 된다. */
  let owner: Socket | null = null;
  const waiting: Array<() => void> = [];
  const sockets = new Set<Socket>();

  async function acquire(socket: Socket): Promise<void> {
    while (owner !== null && owner !== socket) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    owner = socket;
  }

  function release(socket: Socket): void {
    if (owner !== socket) return;
    owner = null;
    for (const wake of waiting.splice(0)) wake();
  }

  function handle(socket: Socket): void {
    sockets.add(socket);
    let buffer: Buffer = Buffer.alloc(0);
    let started = false;
    let batch: Buffer[] = [];
    /** 이 소켓의 메시지를 받은 순서대로 하나씩 처리하게 하는 줄. */
    let queue: Promise<void> = Promise.resolve();

    async function run(messages: Buffer): Promise<void> {
      await acquire(socket);
      const response = await db.execProtocolRaw(messages);
      if (!socket.destroyed) socket.write(response);
      if (endsIdle(response)) release(socket);
    }

    function readStartup(): boolean {
      if (buffer.length < 8) return false;
      const length = buffer.readInt32BE(0);
      if (buffer.length < length) return false;
      const code = buffer.readInt32BE(4);
      buffer = buffer.subarray(length);
      if (code === SSL_REQUEST_CODE || code === GSS_REQUEST_CODE) {
        socket.write("N"); // TLS를 쓰지 않는다고 답한다
      } else if (code === CANCEL_REQUEST_CODE) {
        socket.end();
      } else {
        started = true;
        socket.write(GREETING);
      }
      return true;
    }

    function readMessage(): boolean {
      if (buffer.length < 5) return false;
      const length = buffer.readInt32BE(1) + 1;
      if (buffer.length < length) return false;
      const type = buffer[0];
      const one = buffer.subarray(0, length);
      buffer = buffer.subarray(length);
      if (type === TERMINATE) {
        socket.end();
        return true;
      }
      batch.push(one);
      // 답(ReadyForQuery)이 돌아오는 메시지에서 묶음을 끊어 PGlite에 넘긴다.
      if (type === QUERY || type === SYNC) {
        const messages = Buffer.concat(batch);
        batch = [];
        queue = queue
          .then(() => run(messages))
          .catch(() => {
            socket.destroy();
          });
      }
      return true;
    }

    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (started ? readMessage() : readStartup()) {
        // 완성된 메시지를 모두 꺼낸다
      }
    });
    socket.on("error", () => {});
    socket.on("close", () => {
      sockets.delete(socket);
      // 트랜잭션을 쥔 채 끊겼으면 취소하고 세션을 내놓는다.
      queue = queue
        .then(async () => {
          if (owner !== socket) return;
          await db.execProtocolRaw(ROLLBACK);
          release(socket);
        })
        .catch(() => release(socket));
    });
  }

  return new Promise((resolve, reject) => {
    const server: Server = createServer(handle);
    server.once("error", reject);
    server.listen(port, LOCAL_E2E_HOST, () => {
      const address = server.address();
      const listening =
        typeof address === "object" && address !== null ? address.port : port;
      resolve({
        port: listening,
        close: () =>
          new Promise<void>((done) => {
            for (const socket of sockets) socket.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}
