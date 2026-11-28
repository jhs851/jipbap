interface EmptyWeekProps {
  isPast: boolean;
}

/** 식단이 없는 주의 빈 화면 (docs/design.md 2.7). 가운데 정렬, 위아래 여백 32 */
export function EmptyWeek({ isPast }: EmptyWeekProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p className="text-title">
        {isPast ? "이 주에는 식단이 없습니다" : "이 주는 아직 식단이 없습니다"}
      </p>
      <p className="text-body text-ink-muted">
        {isPast
          ? "지난 주는 보기 전용이라 새로 짤 수 없습니다."
          : "새로 짜기를 누르면 일주일 식단이 만들어집니다."}
      </p>
    </div>
  );
}
