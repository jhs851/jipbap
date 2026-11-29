"use client";

import { LoadError } from "../_components/load-error";

interface RecipesErrorProps {
  error: unknown;
  retry: () => void;
}

/** 레시피 목록·추가 폼·수정 폼을 불러오지 못했을 때 (읽기 실패, docs/design.md 1.9, 4.2, 4.5) */
export default function RecipesError({ error, retry }: RecipesErrorProps) {
  return <LoadError error={error} retry={retry} />;
}
