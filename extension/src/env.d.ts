/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 서버 주소. wxt.config.ts가 빌드 모드마다 넣는다. */
  readonly JIPBAP_API_BASE_URL: string;
}
