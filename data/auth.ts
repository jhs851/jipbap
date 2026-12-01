import "server-only";

/**
 * 앱 서버의 로그인 인스턴스 (B3-01). 설정 자체는 data/auth-core.ts의 createAuth 한 곳이다.
 * 여기는 환경 변수를 읽어 운영·개발 서버의 인스턴스를 만든다(getAuth).
 */
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { type Auth, createAuth, type SocialOptions } from "./auth-core.ts";

/** 환경 변수의 Apple·Google 설정. 값이 없는 수단은 꺼진다. */
function socialFromEnv(): SocialOptions {
  const social: SocialOptions = {};
  const appleClientId = process.env.APPLE_CLIENT_ID;
  if (appleClientId !== undefined && appleClientId !== "") {
    social.apple = {
      clientId: appleClientId,
      clientSecret: process.env.APPLE_CLIENT_SECRET,
    };
  }
  const googleClientIds = (process.env.GOOGLE_CLIENT_ID ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id !== "");
  if (googleClientIds.length > 0) {
    social.google = {
      clientIds: googleClientIds,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }
  return social;
}

let cached: { auth: Auth; db: Database } | undefined;

/**
 * 운영·개발 서버의 인스턴스. 환경 변수가 없으면 시작하지 않는다 (키 없이 아무 세션이나 받는 일을 막는다).
 * 앱의 DB(getDb)가 바뀌면 새로 만든다. 운영에서는 getDb가 늘 같은 값이라 한 번만 만든다 (앱용 API 테스트는 DB를 바꿔 끼운다).
 */
export function getAuth(): Auth {
  const db = getDb();
  if (cached !== undefined && cached.db === db) return cached.auth;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (secret === undefined || secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET이 없거나 32자보다 짧습니다 (.env.example)",
    );
  }
  if (baseURL === undefined || baseURL === "") {
    throw new Error("BETTER_AUTH_URL이 없습니다 (.env.example)");
  }
  const auth = createAuth({ db, secret, baseURL, social: socialFromEnv() });
  cached = { auth, db };
  return auth;
}
