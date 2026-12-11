import "server-only";

/**
 * 대화 문맥에 넣는 몸 정보 (v3 묶음 나, docs/api-v3.md 8.8, 공통 사실 4, 팀 기본값 9). 서버 전용이다.
 *
 * AI로 가는 몸 정보는 이 함수 하나만 거른다. buildAssistantContext(data/assistant/prompt.ts)가 부른다.
 * 1. ① 몸 정보 저장 + ② 몸 정보 AI 전송 + AI 켜짐 + AI 첫 사용 동의가 모두 유효할 때만 줄을 낸다(아니면 null — 문맥에 몸 정보가 아예 없다).
 *    ②나 ①을 거두면 그다음 요청부터 몸 정보가 가지 않는다 (B3-40 4번).
 * 2. 몸무게 기록은 직접 넣은 줄만, 체지방률은 넣지 않는다. 지금 몸무게(가장 최근 줄)가 건강 앱 출처면 그 사실만 적는다.
 * 3. 키 출처가 건강 앱이면 키를 넣지 않는다(331행). 넣은 기초대사량의 "그날 몸무게"와 목표 몸무게는 건강 앱 값에서 왔을 수 있어 넣지 않는다.
 * 몸 정보 도구(B3-44)가 생기면 이 줄들의 모양을 그 티켓에서 다듬는다. 거르는 규칙(1~3)은 그대로 둔다.
 */
import { desc, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { bodyProfiles, weightRecords } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type {
  BodyActivity,
  BodyGoalKind,
  BodySex,
} from "../../domain/body-profile.ts";
import { canSendBodyInfoToAi } from "../body-consent.ts";

/** 몸 정보 문맥 줄의 첫 줄. 말로 시키기 기록이 "문맥에 몸 정보를 넣었나"를 이 글로 본다 (api-v3 19.1 bodyInfoIncluded). */
export const BODY_CONTEXT_HEADER = "몸 정보 (사용자가 AI로 보내는 데 동의함):";

/** 문맥에 넣는 직접 몸무게 기록의 최대 줄 수 (최신부터). 대화마다 다시 보내므로 길이를 묶어 둔다. */
export const BODY_CONTEXT_WEIGHT_RECORDS = 10;

const SEX_NAMES: Record<BodySex, string> = { male: "남", female: "여" };
const ACTIVITY_NAMES: Record<BodyActivity, string> = {
  sedentary: "앉아서 지냄",
  active: "활동적",
  very_active: "매우 활동적",
};
const GOAL_NAMES: Record<BodyGoalKind, string> = {
  maintain: "유지",
  lose: "감량",
  gain: "증량",
};

function kg(value: number): string {
  return `${value.toFixed(1)} kg`;
}

/**
 * 그 사람의 몸 정보 문맥 줄들. AI로 보내면 안 되는 사람·몸 정보가 없는 사람은 null.
 * 몸 정보 줄이 없어도 직접 몸무게 기록이 있으면 그것만 낸다.
 */
export async function loadBodyContextForAi(
  userId: UserId,
  db: Database,
): Promise<string[] | null> {
  if (!(await canSendBodyInfoToAi(userId, db))) return null;
  const [profile] = await db
    .select()
    .from(bodyProfiles)
    .where(eq(bodyProfiles.userId, userId));
  const records = await db
    .select()
    .from(weightRecords)
    .where(eq(weightRecords.userId, userId))
    .orderBy(desc(weightRecords.date));
  if (profile === undefined && records.length === 0) return null;

  const lines = [BODY_CONTEXT_HEADER];
  if (profile !== undefined) {
    lines.push(`- 태어난 해: ${profile.birthYear}`);
    if (profile.sex !== null) {
      lines.push(`- 계산용 성별: ${SEX_NAMES[profile.sex]}`);
    }
    if (profile.heightCm !== null) {
      lines.push(
        profile.heightSource === "health"
          ? "- 키: 건강 앱 값이라 보낼 수 없음"
          : `- 키: ${profile.heightCm.toFixed(1)} cm`,
      );
    }
    lines.push(
      `- 활동량: ${ACTIVITY_NAMES[profile.activity]}`,
      `- 근력 운동: ${profile.strengthTraining ? "함" : "안 함"}`,
      profile.goalKind === "maintain"
        ? `- 목표: 유지 (정한 날 ${profile.goalSetOn})`
        : `- 목표: ${GOAL_NAMES[profile.goalKind]} ${kg(profile.goalAmountKg ?? 0)} / ${profile.goalWeeks}주 (정한 날 ${profile.goalSetOn}, 목표 날짜 ${profile.goalTargetDate})`,
    );
    if (profile.bmrKcal !== null) {
      lines.push(
        `- 넣은 기초대사량: ${profile.bmrKcal} kcal (잰 날 ${profile.bmrMeasuredOn})`,
      );
    }
  }
  const latest = records[0];
  if (latest?.source === "health") {
    lines.push("- 지금 몸무게: 건강 앱 값이라 보낼 수 없음");
  }
  const manual = records
    .filter((record) => record.source === "manual")
    .slice(0, BODY_CONTEXT_WEIGHT_RECORDS);
  if (manual.length > 0) {
    lines.push("- 직접 넣은 몸무게 기록 (최신순):");
    for (const record of manual) {
      const muscle =
        record.skeletalMuscleKg === null
          ? ""
          : `, 골격근량 ${kg(record.skeletalMuscleKg)}`;
      lines.push(`  - ${record.date}: ${kg(record.weightKg ?? 0)}${muscle}`);
    }
  }
  return lines;
}
