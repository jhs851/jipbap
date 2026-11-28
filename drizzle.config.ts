/**
 * drizzle-kit 설정. `pnpm db:generate`(스키마가 달라진 만큼의 SQL 파일 만들기)만 이 파일을 쓴다.
 *
 * DB 접속 정보는 여기에 두지 않는다. SQL 파일을 DB에 적용하는 일은 db/migrate.ts가
 * 다른 스크립트와 같은 연결 코드(인증서 검증 포함)로 한다.
 */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./db/migrations",
});
