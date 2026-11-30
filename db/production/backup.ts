/**
 * 운영용 DB 백업 (B-20). `pnpm db:prod:backup`으로 실행한다. 읽기만 하고 아무것도 바꾸지 않는다.
 *
 * - 접속은 db:prod:setup과 같은 장치를 거친다 (db/production/connect.ts: 사람이 치는 터미널, 주소·비밀번호 붙여 넣기,
 *   개발용 프로젝트면 거절, 대상 프로젝트 확인 뒤 `prod` 입력).
 * - 우리 앱의 표를 이 PC의 저장소 밖 폴더(~/jipbap-backups/prod-<한국 시각>, JIPBAP_BACKUP_DIR로 바꿀 수 있다)에 저장한다
 *   (db/backup/backup-data.ts). 주소·비밀번호는 저장하지 않는다.
 * - 복원은 db:prod:restore(운영), db:restore:dev(개발 DB에 넣어 보기). README "데이터 백업과 복원".
 */
import { drizzle } from "drizzle-orm/node-postgres";
import {
  defaultBackupFolder,
  exportBackup,
  writeBackup,
} from "../backup/backup-data.ts";
import { describeBackup } from "../backup/summary.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { connectProduction } from "./connect.ts";

await runScript("운영용 DB 백업", async () => {
  const { pool } = await connectProduction(
    "운영용 DB의 데이터를 이 PC(저장소 밖)에 백업합니다. 읽기만 하고 아무것도 바꾸지 않습니다.",
  );
  try {
    const backup = await exportBackup(drizzle(pool, { schema }), "prod");
    const folder = defaultBackupFolder("prod");
    writeBackup(folder, backup);
    console.log(`[성공] 백업: ${folder}`);
    console.log(describeBackup(backup.manifest));
  } finally {
    await pool.end();
  }
});
