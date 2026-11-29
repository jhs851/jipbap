import { Suspense } from "react";
import { ScreenTitle } from "../_components/screen-title";
import { ShoppingScreen } from "./shopping-screen";
import { ShoppingSkeleton } from "./shopping-skeleton";

/**
 * 장보기 화면 (docs/design.md 3장). 제목은 바로 보이고, 주소(searchParams)와 오늘, DB는
 * 요청마다 다른 값이라 <Suspense> 안에서 읽는다 (Cache Components, docs/api.md 17장).
 */
export default function ShoppingPage({ searchParams }: PageProps<"/shopping">) {
  return (
    <div className="px-4">
      <ScreenTitle>장보기</ScreenTitle>
      <Suspense fallback={<ShoppingSkeleton />}>
        <ShoppingScreen searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
