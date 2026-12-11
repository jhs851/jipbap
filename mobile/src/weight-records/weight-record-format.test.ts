import type { WeightRecordView } from "../../../domain/body-profile.ts";
import { deleteAlertBody } from "./weight-record-format";

const TODAY = "2026-12-11";

function record(
  date: string,
  weightKg: number,
  source: WeightRecordView["source"],
): WeightRecordView {
  return {
    date,
    weightKg,
    skeletalMuscleKg: null,
    bodyFatPct: null,
    source,
  };
}

// 최신순: 12.10 건강 앱 73.4, 12.8 직접 73.6
const HEALTH = record("2026-12-10", 73.4, "health");
const MANUAL = record("2026-12-08", 73.6, "manual");
const RECORDS = [HEALTH, MANUAL];

describe("F3-59 5번 지우기 확인 본문의 지운 날 문장 (design-v3 49.3, 56.3)", () => {
  it("건강 앱 줄: 다시 가져오지 않는다는 문장 (연결 여부와 상관없이), 그 뒤 지금 몸무게 문장", () => {
    for (const linked of [true, false])
      expect(deleteAlertBody(HEALTH, RECORDS, TODAY, linked)).toBe(
        "12.10(목) 73.4 kg 기록이 지워지고 되돌릴 수 없습니다. 건강 앱의 기록은 그대로이지만, 이 날의 건강 앱 값은 다시 가져오지 않습니다. 이 날에 직접 넣으면 다시 기록됩니다. 지금 몸무게는 12.8(화) 73.6 kg이 됩니다.",
      );
  });

  it("직접 넣은 줄이고 건강 앱을 연결한 기기: 이 날의 건강 앱 값은 가져오지 않는다", () => {
    expect(deleteAlertBody(MANUAL, RECORDS, TODAY, true)).toBe(
      "12.8(화) 73.6 kg 기록이 지워지고 되돌릴 수 없습니다. 이 날의 건강 앱 값은 가져오지 않습니다.",
    );
  });

  it("건강 앱을 연결하지 않은 기기의 직접 넣은 줄: 건강 앱 문장이 없다", () => {
    expect(deleteAlertBody(MANUAL, RECORDS, TODAY, false)).toBe(
      "12.8(화) 73.6 kg 기록이 지워지고 되돌릴 수 없습니다.",
    );
  });
});
