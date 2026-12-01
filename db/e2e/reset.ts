/**
 * E2E 테스트용 로컬 DB 초기화. `pnpm e2e:db:reset`으로 실행한다. 로컬 서버(pnpm e2e:db)가 떠 있어야 한다.
 * 모든 테이블을 비우고 고정 계정(db/e2e/account.ts)과 그 사람의 시드를 다시 넣는다. 테스트는 이 명령 대신 같은 일을 하는 resetE2eDatabase()를 부른다.
 *
 * 접속 대상은 이 PC 안의 로컬 DB 하나로 고정이다. 환경 변수의 주소(DATABASE_URL 등)를 읽지 않는다.
 */
import { runScript } from "../run-script.ts";
import { resetE2eDatabase } from "./prepare.ts";

await runScript("E2E용 DB 초기화", async () => {
  const seeded = await resetE2eDatabase();
  console.log(
    `[성공] E2E용 DB 초기화: 모든 테이블을 비우고 고정 계정을 만들어 재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개, ` +
      "설정 기본값을 다시 넣었습니다. 식단은 0개입니다.",
  );
});
