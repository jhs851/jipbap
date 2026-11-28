/**
 * E2E 테스트용 DB 초기화. `pnpm e2e:db:reset`으로 실행한다.
 * 모든 테이블을 비우고 시드를 다시 넣는다. 그 DB에 넣어 둔 식단, 체크, 직접 추가한 레시피가 전부 사라진다.
 *
 * E2E_DATABASE_URL_SESSION의 DB에만 접속한다. 아래에 해당하면 아무것도 지우지 않고 끝낸다.
 * - 주소가 없거나, 앱이 쓰는 DB(DATABASE_URL, DATABASE_URL_SESSION)와 같은 DB다.
 * - 그 DB에 E2E 테스트용 표시가 없다 (pnpm e2e:db:setup을 거치지 않은 DB).
 */
import { runScript } from "../run-script.ts";
import { resetE2eDatabase } from "./prepare.ts";

await runScript("E2E용 DB 초기화", async () => {
  const seeded = await resetE2eDatabase();
  console.log(
    `[성공] E2E용 DB 초기화: 모든 테이블을 비우고 재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개, ` +
      `설정 기본값을 다시 넣었습니다. 식단은 0개입니다.`,
  );
});
