/**
 * 테스트에서 `import "server-only"`를 대신하는 빈 모듈 (vitest.config.ts가 연결한다).
 *
 * data/의 파일은 첫 줄에 `import "server-only"`를 적어 클라이언트 컴포넌트가 가져오면 빌드가 실패하게 한다.
 * 그 처리는 Next.js가 빌드할 때 하는 일이라 Vitest는 "server-only"라는 모듈을 찾지 못한다.
 * Next.js의 테스트 안내(Jest)도 같은 방법으로 빈 모듈을 연결한다.
 */
export {};
