"use client";

import { LoadError } from "../_components/load-error";

interface ShoppingErrorProps {
  error: unknown;
  retry: () => void;
}

/** 장보기 화면을 불러오지 못했을 때 (읽기 실패, docs/design.md 1.9, 3.6) */
export default function ShoppingError({ error, retry }: ShoppingErrorProps) {
  return <LoadError error={error} retry={retry} />;
}
