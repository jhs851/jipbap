import { resolve } from "node:path";

/** 마이그레이션 SQL 파일이 있는 폴더. 스크립트와 테스트는 저장소 맨 위에서 실행된다. */
export const MIGRATIONS_FOLDER = resolve(process.cwd(), "db/migrations");
