/**
 * 개발용 DB 백업·복원 (B-20). 백업 확인과 복원 연습에 쓴다. .env.local의 개발용 DB(DATABASE_URL_SESSION)에만 닿는다.
 *
 *   pnpm db:backup                          개발용 DB를 ~/jipbap-backups/dev-<시각>에 백업 (읽기만)
 *   pnpm db:restore:dev <백업 폴더> --yes     개발용 DB의 데이터를 그 백업으로 바꾼다 (운영 백업을 넣어 보는 확인에도 쓴다)
 *
 * 복원은 바꾸기 전에 개발용 DB의 지금 상태를 dev-before-restore-<시각>에 먼저 백업한다. --yes가 없으면 바꾸지 않는다.
 */
import { connect } from "../client.ts";
import { runScript } from "../run-script.ts";
import {
  defaultBackupFolder,
  exportBackup,
  readBackup,
  restoreBackup,
  writeBackup,
} from "./backup-data.ts";
import { describeBackup } from "./summary.ts";

const [command, folder, flag] = process.argv.slice(2);

await runScript(
  command === "restore" ? "개발용 DB 복원" : "개발용 DB 백업",
  async () => {
    if (command !== "backup" && command !== "restore") {
      throw new Error("쓰는 법: dev.ts backup | restore <백업 폴더> --yes");
    }
    if (command === "restore" && (folder === undefined || flag !== "--yes")) {
      throw new Error(
        "쓰는 법: pnpm db:restore:dev <백업 폴더> --yes (개발용 DB의 데이터가 바뀝니다. --yes로 확인)",
      );
    }
    const backup = command === "restore" ? readBackup(folder ?? "") : null;
    const { db, close } = connect("DATABASE_URL_SESSION");
    try {
      if (backup === null) {
        const made = await exportBackup(db, "dev");
        const target = defaultBackupFolder("dev");
        writeBackup(target, made);
        console.log(`[성공] 백업: ${target}`);
        console.log(describeBackup(made.manifest));
        return;
      }
      console.log(`넣을 백업: ${folder}`);
      console.log(describeBackup(backup.manifest));
      const before = await exportBackup(db, "dev");
      const safety = defaultBackupFolder("dev-before-restore");
      writeBackup(safety, before);
      console.log(`[성공] 바꾸기 전 백업: ${safety}`);
      const result = await restoreBackup(db, backup);
      console.log(
        `[성공] 복원: 레시피 ${result.rowCounts.recipes}개, 식단 ${result.rowCounts.weekly_plans}주 (모든 표의 행 수가 백업과 같음)`,
      );
    } finally {
      await close();
    }
  },
);
