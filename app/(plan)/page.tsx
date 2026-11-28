import { Suspense } from "react";
import { PlanPageSkeleton } from "./plan-page-skeleton";
import { PlanScreen } from "./plan-screen";

/**
 * 식단 화면 (docs/design.md 2장). 보이는 제목은 두지 않는다. 주 이동 줄이 제목 자리를 맡는다 (2.1).
 *
 * 주소(searchParams)와 오늘은 요청마다 다른 값이라 <Suspense> 안에서 읽는다 (Cache Components).
 * 그 바깥(제목, 하단 탭)은 미리 만들어 둔 화면으로 바로 나간다.
 */
export default function PlanPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <h1 className="sr-only">식단</h1>
      <Suspense fallback={<PlanPageSkeleton />}>
        <PlanScreen searchParams={searchParams} />
      </Suspense>
    </>
  );
}
