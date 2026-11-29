/**
 * 앱용 API 테스트에서 db/client.ts 자리에 넣는 값 (docs/api-v2.md 7.1).
 *
 * vi.mock의 factory가 이 파일을 불러온다. 이 파일은 아무것도 import하지 않는다.
 * db/client.ts를 부르는 파일(data/의 함수)을 import하면 mock을 만드는 도중에 다시 mock을 찾게 되어 순환이 생긴다.
 * 어느 DB를 줄지는 route-test-database.ts의 setUpRouteTestDatabase가 connectAppDb로 정한다.
 */

let connected: unknown;

/** 테스트 DB를 앱의 DB로 붙인다. undefined면 DB에 닿지 못한 것처럼 된다. */
export function connectAppDb(db: unknown): void {
  connected = db;
}

/** vi.mock("<상대 경로>/db/client.ts", ...)의 factory가 돌려주는 값. */
export const appDbMock = {
  getDb: (): unknown => {
    if (connected === undefined) {
      throw new Error("DB에 닿지 못했다 (테스트)");
    }
    return connected;
  },
};
