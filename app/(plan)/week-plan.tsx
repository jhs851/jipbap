import { getWeekPlanView } from "@/data/week-plan";
import { WeekPlanBoard } from "./week-plan-board";

interface WeekPlanProps {
  weekStart: string;
  initialDay: string;
}

/**
 * 한 주의 식단을 DB에서 읽는 서버 컴포넌트. 읽기가 실패하면 예외가 error.tsx(오류 화면)로 간다 (V5).
 * DB를 읽으므로 <Suspense> 안에 있어야 한다 (Cache Components). 경계는 plan-screen.tsx에 있다.
 */
export async function WeekPlan({ weekStart, initialDay }: WeekPlanProps) {
  const view = await getWeekPlanView(weekStart);

  return <WeekPlanBoard view={view} initialDay={initialDay} />;
}
