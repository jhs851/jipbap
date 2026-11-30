/**
 * 운영용 DB 복원 (B-20). `pnpm db:prod:restore <백업 폴더>`로 실행한다. **운영의 지금 데이터를 백업 때로 통째로 바꾼다.**
 *
 * 장치:
 * - 접속은 db:prod:setup과 같다 (사람이 치는 터미널, 주소 붙여 넣기, 대상 확인 뒤 `prod`).
 * - 접속 전에 백업 폴더를 읽어 무엇을 넣을지(만든 시각, 행 수) 보여 준다. 파일이 manifest와 다르면 멈춘다.
 * - 바꾸기 전에 **운영의 지금 상태를 먼저 백업**한다 (~/jipbap-backups/prod-before-restore-<시각>). 되돌릴 길을 남긴다.
 * - 마지막으로 `restore`를 직접 쳐야 진행한다.
 * - 마이그레이션 상태가 백업과 다르면 바꾸지 않는다. 바꾸는 것은 한 트랜잭션이라 중간에 실패하면 아무것도 바뀌지 않는다.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import {
  defaultBackupFolder,
  exportBackup,
  readBackup,
  restoreBackup,
  writeBackup,
} from "../backup/backup-data.ts";
import { describeBackup } from "../backup/summary.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { assertHumanTerminal, connectProduction } from "./connect.ts";
import { askVisible } from "./terminal-input.ts";

const RESTORE_WORD = "restore";

await runScript("운영용 DB 복원", async () => {
  assertHumanTerminal();
  const folder = process.argv[2];
  if (folder === undefined) {
    throw new Error("쓰는 법: pnpm db:prod:restore <백업 폴더>");
  }
  const backup = readBackup(folder);
  console.log(`넣을 백업: ${folder}`);
  console.log(describeBackup(backup.manifest));
  console.log("");

  const { pool } = await connectProduction(
    "운영용 DB의 데이터를 위 백업으로 바꿉니다. 바꾸기 전에 지금 상태를 먼저 백업합니다.",
  );
  try {
    const db = drizzle(pool, { schema });
    const before = await exportBackup(db, "prod");
    const safety = defaultBackupFolder("prod-before-restore");
    writeBackup(safety, before);
    console.log(`[성공] 바꾸기 전 백업: ${safety}`);
    console.log(describeBackup(before.manifest));
    console.log("");
    const answer = await askVisible(
      `운영의 지금 데이터가 넣을 백업으로 바뀝니다. 진행하려면 ${RESTORE_WORD} 를 치고 Enter (그 밖의 입력은 멈춤): `,
    );
    if (answer !== RESTORE_WORD) {
      throw new Error(
        "확인 답이 아니어서 멈췄습니다. 아무것도 바꾸지 않았습니다.",
      );
    }
    const result = await restoreBackup(db, backup);
    console.log(
      `[성공] 복원: 레시피 ${result.rowCounts.recipes}개, 식단 ${result.rowCounts.weekly_plans}주. 되돌리려면 ${safety}로 다시 복원합니다.`,
    );
  } finally {
    await pool.end();
  }
});
