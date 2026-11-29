"use client";

import { LoadError } from "../_components/load-error";

interface PlanErrorProps {
  error: unknown;
  retry: () => void;
}

/** 식단 화면을 불러오지 못했을 때 (읽기 실패, docs/design.md 1.9) */
export default function PlanError({ error, retry }: PlanErrorProps) {
  return <LoadError error={error} retry={retry} />;
}
