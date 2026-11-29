import { RecipeFormHeader } from "./recipe-form-header";

const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

interface RecipeFormSkeletonProps {
  title: string;
}

/**
 * 폼을 불러오는 동안 (docs/design.md 4.5의 "수정 폼 로딩"). 뒤로 가기 버튼과 제목은 바로 보이고,
 * 입력 칸 자리(48 × 4, 사이 16)와 재료 카드 2장 자리가 로딩 뼈대다.
 * 재료 카드 자리는 기존 재료 카드 한 장의 바깥 높이다: 안쪽 12 + 선택 칸 48 + 12 + 분량 칸 48 + 8 + 검색어 줄 20 + 12 = 160, 테두리를 더해 162 (1.5).
 */
export function RecipeFormSkeleton({ title }: RecipeFormSkeletonProps) {
  return (
    <div className="px-4 pb-6">
      <RecipeFormHeader title={title} />
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <div aria-hidden="true">
        <div className="flex flex-col gap-4 pt-2">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={`h-12 rounded-control ${BLOCK}`} />
          ))}
        </div>
        <div className="mt-6 flex flex-col gap-2">
          {[0, 1].map((index) => (
            <div
              key={index}
              className={`box-content h-28 rounded-card border border-transparent py-6 ${BLOCK}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
