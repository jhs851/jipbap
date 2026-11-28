import { expect } from "vitest";

/**
 * DB가 그 제약으로 거절했는지 확인한다.
 * Drizzle은 DB 오류를 감싸서 던지므로 원래 오류(cause)의 제약 이름을 본다.
 */
export async function expectRejectedBy(
  run: PromiseLike<unknown>,
  constraint: string,
): Promise<void> {
  const error: unknown = await Promise.resolve(run).then(
    () => null,
    (reason: unknown) => reason,
  );

  expect(error, `"${constraint}" 제약으로 거절돼야 한다`).toBeInstanceOf(Error);
  expect((error as Error).cause).toMatchObject({ constraint });
}
