import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { exportBackup, restoreBackup } from "../db/backup/backup-data.ts";
import {
  authUsers,
  conversations,
  conversationTurns,
  personalDataErasures,
} from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { insertApprovedUser } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { ApplyLine } from "../domain/assistant-action.ts";
import type { ConversationReply } from "../domain/conversation.ts";
import {
  appendConversationTurn,
  deleteAllConversations,
  deleteConversation,
  endConversation,
  listConversations,
  PERSONAL_DATA_ERASURE_RETENTION_MS,
  purgeExpiredConversations,
  purgeExpiredPersonalDataErasures,
  readConversation,
  recordConversationApplied,
  startConversation,
} from "./conversations.ts";

// B3-37 대화 기록 저장·90일·지우기 (서버). 설계: docs/api-v3.md 8.1·8.3·8.5·8.9.
// 대화를 만드는 길(되묻기 응답)은 B3-38이 대화 입력에 잇는다. 여기서는 그 길이 부를 저장 함수를 직접 부른다.

const X = "conv-x" as UserId;
const Y = "conv-y" as UserId;
const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-06T03:00:00.000Z");

const ASK: ConversationReply = {
  kind: "clarification",
  text: "몇 주 안에요?",
  lines: null,
};
const PROPOSAL: ConversationReply = {
  kind: "proposal",
  text: null,
  lines: {
    lines: [],
    notes: [
      {
        reason: "not_understood",
        date: null,
        slot: null,
        weekStart: null,
        ingredientId: null,
        quote: null,
        screen: null,
        candidates: null,
        fieldErrors: null,
      },
    ],
  },
};
const APPLIED: readonly ApplyLine[] = [
  {
    action: {
      type: "mark_meal_out",
      date: "2026-12-09",
      slot: "dinner",
      kind: "eat_out",
    },
    basis: { before: "recipe:12", after: "out:" },
  },
];

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(conversations);
  await test.db.delete(personalDataErasures);
  await test.db.delete(authUsers);
  await insertApprovedUser(test.db, X);
  await insertApprovedUser(test.db, Y);
});

const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);

/** 되묻기로 시작해 turns개 턴이 된 대화 (2턴째부터 되묻기). */
async function conversationWith(
  userId: UserId,
  turns: number,
  firstText = "다음 주에 외식 하나 넣어 줘",
  start = T0,
): Promise<number> {
  const { id } = await startConversation(
    userId,
    { userText: firstText, reply: ASK },
    test.db,
    start,
  );
  for (let turn = 2; turn <= turns; turn++) {
    const result = await appendConversationTurn(
      userId,
      id,
      { userText: `${turn}번째 말`, reply: ASK },
      test.db,
      new Date(start.getTime() + turn * 1000),
    );
    expect(result.ok).toBe(true);
  }
  return id;
}

/** 그 사람과 상관없이 public 표마다 줄 수 (대화 표 둘 제외). 대화 기록 저장이 다른 표를 건드리지 않는지 본다. */
async function rowCountsExceptConversations(): Promise<Record<string, number>> {
  const tables = (
    await test.db.execute<{ name: string }>(
      sql`select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
    )
  ).rows
    .map((row) => row.name)
    .filter((name) => !["conversations", "conversation_turns"].includes(name));
  const counts: Record<string, number> = {};
  for (const name of tables) {
    const result = await test.db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(name)}`,
    );
    counts[name] = result.rows[0]?.n ?? 0;
  }
  return counts;
}

describe("B3-37 1번: 되묻기가 나온 대화는 턴마다 사용자 말·AI 응답·적용한 일·시각이 그 사람의 기록에 남는다", () => {
  it("되묻기 → 이어 말함 → 할 일 목록 → 적용", async () => {
    const { id } = await startConversation(
      X,
      {
        userText: "다음 주에 외식 하나 넣어 줘",
        reply: ASK,
        idempotencyKey: "k-1",
      },
      test.db,
      T0,
    );
    const second = await appendConversationTurn(
      X,
      id,
      { userText: "수요일 저녁", reply: PROPOSAL, idempotencyKey: "k-2" },
      test.db,
      at(60_000),
    );
    expect(second).toEqual({ ok: true, turn: 2, limitReached: false });
    expect(
      await recordConversationApplied(X, id, APPLIED, test.db, at(90_000)),
    ).toEqual({ ok: true });

    const read = await readConversation(X, id, test.db);
    expect(read).toEqual({
      ok: true,
      view: {
        id,
        state: "applied",
        startedAt: T0.toISOString(),
        lastActivityAt: at(90_000).toISOString(),
        turns: [
          {
            turnNo: 1,
            userText: "다음 주에 외식 하나 넣어 줘",
            replyKind: "clarification",
            replyText: "몇 주 안에요?",
            replyLines: null,
            appliedLines: null,
            at: T0.toISOString(),
          },
          {
            turnNo: 2,
            userText: "수요일 저녁",
            replyKind: "proposal",
            replyText: null,
            replyLines: PROPOSAL.lines,
            appliedLines: APPLIED,
            at: at(60_000).toISOString(),
          },
        ],
      },
    });
    const [row] = await test.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));
    expect(row).toMatchObject({
      userId: X,
      turnCount: 2,
      state: "applied",
      endedAt: at(90_000),
    });
  });

  it("도구 원문·문맥 칸이 없다: 턴 줄에는 말·응답·목록·초안·적용 줄·시각·키·상태만 있다", async () => {
    const id = await conversationWith(X, 1);
    const [turn] = await test.db
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.conversationId, id));
    expect(Object.keys(turn ?? {}).sort()).toEqual(
      [
        "appliedAt",
        "appliedLines",
        "completedAt",
        "conversationId",
        "createdAt",
        "id",
        "idempotencyKey",
        "replyKind",
        "replyLines",
        // 레시피 초안 턴의 초안 (B3-38: 같은 키로 다시 보냈을 때 그대로 돌려준다)
        "replyRecipeDraft",
        "replyText",
        "status",
        "turnNo",
        "userText",
      ].sort(),
    );
  });

  it("새 대화를 시작하면 그 사람의 열린 대화는 superseded로 끝나고, 다른 사람의 열린 대화는 그대로다", async () => {
    const old = await conversationWith(X, 2);
    const other = await conversationWith(Y, 1);
    const fresh = await conversationWith(X, 1, "새 대화", at(DAY_MS));

    const list = await listConversations(X, test.db);
    expect(list.map((item) => [item.id, item.state])).toEqual([
      [fresh, "open"],
      [old, "superseded"],
    ]);
    expect(
      await appendConversationTurn(
        X,
        old,
        { userText: "더", reply: ASK },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "conversation_ended" });
    expect((await listConversations(Y, test.db))[0]).toMatchObject({
      id: other,
      state: "open",
    });
  });

  it("그만둠은 대화를 끝내지만 마지막으로 주고받은 때를 바꾸지 않는다", async () => {
    const id = await conversationWith(X, 2);
    await endConversation(X, id, test.db, at(10 * DAY_MS));
    const [item] = await listConversations(X, test.db);
    expect(item).toMatchObject({
      state: "abandoned",
      lastActivityAt: at(2000).toISOString(),
    });
    expect(await recordConversationApplied(X, id, APPLIED, test.db)).toEqual({
      ok: false,
      reason: "conversation_ended",
    });
  });

  it("10턴: 9턴째에서 이어 말하면 되고, 10턴째 응답이 또 되묻기면 limitReached이고 11번째는 conversation_turn_limit", async () => {
    const id = await conversationWith(X, 9);
    const tenth = await appendConversationTurn(
      X,
      id,
      { userText: "10번째 말", reply: ASK },
      test.db,
    );
    expect(tenth).toEqual({ ok: true, turn: 10, limitReached: true });
    expect(
      await appendConversationTurn(
        X,
        id,
        { userText: "11", reply: ASK },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "conversation_turn_limit" });
    const [item] = await listConversations(X, test.db);
    expect(item).toMatchObject({ turnCount: 10, state: "turn_limit" });
  });

  it("10턴째 응답이 할 일 목록이면 적용할 수 있고, 더 보내면 conversation_turn_limit", async () => {
    const id = await conversationWith(X, 9);
    expect(
      await appendConversationTurn(
        X,
        id,
        { userText: "10번째 말", reply: PROPOSAL },
        test.db,
      ),
    ).toEqual({ ok: true, turn: 10, limitReached: true });
    expect(
      await appendConversationTurn(
        X,
        id,
        { userText: "11", reply: ASK },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "conversation_turn_limit" });
    expect(await recordConversationApplied(X, id, APPLIED, test.db)).toEqual({
      ok: true,
    });
  });

  it("DB도 11번째 턴과 turn_count 11을 받지 않는다", async () => {
    const id = await conversationWith(X, 10);
    await expect(
      test.db.insert(conversationTurns).values({
        conversationId: id,
        turnNo: 11,
        userText: "x",
        replyKind: "clarification",
        status: "done",
        completedAt: new Date(),
      }),
    ).rejects.toThrow();
    await expect(
      test.db
        .update(conversations)
        .set({ turnCount: 11 })
        .where(eq(conversations.id, id)),
    ).rejects.toThrow();
  });
});

describe("B3-37 2번: 목록·읽기·지우기", () => {
  it("목록은 그 사람의 대화만 마지막으로 주고받은 때가 늦은 것부터, 처음 말은 앞 80글자(글자 단위)", async () => {
    const long = `${"가".repeat(79)}😀😀끝`;
    const a = await conversationWith(X, 1, "첫 대화", T0);
    const b = await conversationWith(X, 3, long, at(DAY_MS));
    await conversationWith(Y, 1, "와이의 대화", at(2 * DAY_MS));
    // 먼저 시작한 a를 나중에 다시 주고받은 것처럼: 시작은 a가 빠르지만 순서는 마지막으로 주고받은 때로 정해진다
    await test.db
      .update(conversations)
      .set({ lastActivityAt: at(3 * DAY_MS) })
      .where(eq(conversations.id, a));

    const list = await listConversations(X, test.db);
    expect(list.map((item) => item.id)).toEqual([a, b]);
    expect(list[1]).toEqual({
      id: b,
      startedAt: at(DAY_MS).toISOString(),
      lastActivityAt: at(DAY_MS + 3000).toISOString(),
      firstText: `${"가".repeat(79)}😀`,
      turnCount: 3,
      state: "open",
    });
    expect(Array.from(list[1]?.firstText ?? "")).toHaveLength(80);
  });

  it("읽기는 응답이 온 턴(done)만 보이고, 남의 번호·없는 번호는 not_found", async () => {
    const id = await conversationWith(X, 2);
    await test.db.insert(conversationTurns).values({
      conversationId: id,
      turnNo: 3,
      userText: "기다리는 중",
      status: "pending",
    });
    const read = await readConversation(X, id, test.db);
    expect(read.ok && read.view.turns.map((turn) => turn.turnNo)).toEqual([
      1, 2,
    ]);
    expect(await readConversation(Y, id, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await readConversation(X, id + 1000, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("한 대화 지우기: 목록·읽기에 다시 나오지 않고 턴도 지워지며, 지운 일이 남는다", async () => {
    const keep = await conversationWith(X, 1);
    const gone = await conversationWith(X, 3, "지울 대화", at(DAY_MS));
    expect(await deleteConversation(X, gone, test.db, at(2 * DAY_MS))).toEqual({
      ok: true,
    });
    expect(
      (await listConversations(X, test.db)).map((item) => item.id),
    ).toEqual([keep]);
    expect(await readConversation(X, gone, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    const turns = await test.db
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.conversationId, gone));
    expect(turns).toEqual([]);
    expect(await test.db.select().from(personalDataErasures)).toEqual([
      {
        userId: X,
        kind: "conversation",
        conversationId: gone,
        erasedAt: at(2 * DAY_MS),
      },
    ]);
  });

  it("모두 지우기: 그 사람의 대화만 모두 지우고 지운 일 한 줄. 다른 사람의 대화는 그대로", async () => {
    await conversationWith(X, 1);
    await conversationWith(X, 2, "둘째", at(DAY_MS));
    const other = await conversationWith(Y, 1);
    expect(await deleteAllConversations(X, test.db, at(2 * DAY_MS))).toEqual({
      ok: true,
    });
    expect(await listConversations(X, test.db)).toEqual([]);
    expect(
      (await listConversations(Y, test.db)).map((item) => item.id),
    ).toEqual([other]);
    expect(await test.db.select().from(personalDataErasures)).toEqual([
      {
        userId: X,
        kind: "all_conversations",
        conversationId: null,
        erasedAt: at(2 * DAY_MS),
      },
    ]);
  });

  it("지울 것이 없으면(없는 번호, 빈 기록) ok이고 지운 일을 남기지 않는다", async () => {
    expect(await deleteConversation(X, 12345, test.db)).toEqual({ ok: true });
    expect(await deleteAllConversations(X, test.db)).toEqual({ ok: true });
    expect(await test.db.select().from(personalDataErasures)).toEqual([]);
  });
});

describe("B3-37 3번 (경계): 매일 정리는 마지막으로 주고받은 때부터 90일 지난 대화를 지운다", () => {
  it("89일 23시간은 남고 90일 0분은 지워진다. 시작이 오래됐어도 마지막으로 주고받은 때가 90일 안이면 남는다", async () => {
    const now = at(200 * DAY_MS);
    const almost = await conversationWith(X, 1, "89일 23시간", at(0));
    const exactly = await conversationWith(X, 1, "90일 0분", at(0));
    const oldButRecent = await conversationWith(X, 2, "오래 이어진", at(0));
    const set = (id: number, lastActivityAt: Date) =>
      test.db
        .update(conversations)
        .set({ lastActivityAt })
        .where(eq(conversations.id, id));
    await set(almost, new Date(now.getTime() - 90 * DAY_MS + 60 * 60 * 1000));
    await set(exactly, new Date(now.getTime() - 90 * DAY_MS));
    await set(oldButRecent, new Date(now.getTime() - DAY_MS));

    expect(await purgeExpiredConversations(test.db, now)).toBe(1);
    expect(
      (await listConversations(X, test.db)).map((item) => item.id).sort(),
    ).toEqual([almost, oldButRecent].sort());
    const turns = await test.db
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.conversationId, exactly));
    expect(turns).toEqual([]);
  });

  it("지울 것이 0개여도 실패하지 않는다", async () => {
    expect(await purgeExpiredConversations(test.db, T0)).toBe(0);
  });

  it("지운 일 줄은 백업 보관 기간(90일)이 지나면 지운다", async () => {
    const id = await conversationWith(X, 1);
    await deleteConversation(X, id, test.db, T0);
    const justBefore = new Date(
      T0.getTime() + PERSONAL_DATA_ERASURE_RETENTION_MS,
    );
    expect(await purgeExpiredPersonalDataErasures(test.db, justBefore)).toBe(0);
    expect(
      await purgeExpiredPersonalDataErasures(test.db, at(91 * DAY_MS)),
    ).toBe(1);
  });
});

describe("B3-37 8번: ① 몸 정보 저장 동의가 없는 사람의 몸 이야기도 대화 기록에 남고, 다른 표에는 아무것도 저장되지 않는다", () => {
  it('"75킬로인데 다음 주 식단 가볍게" → 되묻기', async () => {
    const before = await rowCountsExceptConversations();
    const text = "75킬로인데 다음 주 식단 가볍게";
    const id = await conversationWith(X, 1, text);
    const read = await readConversation(X, id, test.db);
    expect(read.ok && read.view.turns[0]?.userText).toBe(text);
    // 대화 기록 표 밖(몸 정보·몸무게 기록이 생기면 그 표도)의 줄 수가 하나도 바뀌지 않는다
    expect(await rowCountsExceptConversations()).toEqual(before);
  });
});

describe("B3-37 9번: 지운 대화는 지우기 전 백업으로 복원해도 되살아나지 않는다", () => {
  it("한 대화 지움·모두 지움 → 복원 → 지운 대화는 없고 다른 사람의 대화와 지운 뒤에 시작한 대화는 남는다", async () => {
    const xKept = await conversationWith(X, 1, "남길 대화");
    const xGone = await conversationWith(X, 2, "지울 대화", at(DAY_MS));
    const yGone = await conversationWith(Y, 1, "와이가 모두 지울 대화");
    const xOther = await conversationWith(
      X,
      1,
      "엑스의 또 다른 대화",
      at(2 * DAY_MS),
    );
    const backup = await exportBackup(test.db, "test");

    await deleteConversation(X, xGone, test.db, at(3 * DAY_MS));
    await deleteAllConversations(Y, test.db, at(3 * DAY_MS));
    const restored = await restoreBackup(test.db, backup);

    expect(restored.reErasedConversations).toBe(2);
    expect(
      (await listConversations(X, test.db)).map((item) => item.id).sort(),
    ).toEqual([xKept, xOther].sort());
    expect(await readConversation(X, xGone, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await readConversation(Y, yGone, test.db)).toEqual({
      ok: false,
      reason: "not_found",
    });
    // 지운 일 줄은 복원 뒤에도 남는다(다음 복원에도 다시 지우게)
    expect(
      (await test.db.select().from(personalDataErasures))
        .map((row) => row.kind)
        .sort(),
    ).toEqual(["all_conversations", "conversation"]);

    // 복원 뒤 Y가 새로 시작한 대화는 "모두 지움" 뒤에 시작했으므로 다음 복원에서도 지우지 않는다
    const yNew = await conversationWith(
      Y,
      1,
      "복원 뒤 새 대화",
      at(4 * DAY_MS),
    );
    const second = await restoreBackup(
      test.db,
      await exportBackup(test.db, "test"),
    );
    expect(second.reErasedConversations).toBe(0);
    expect(
      (await listConversations(Y, test.db)).map((item) => item.id),
    ).toEqual([yNew]);
  });
});
