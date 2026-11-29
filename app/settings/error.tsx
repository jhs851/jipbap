"use client";

import { LoadError } from "../_components/load-error";

interface SettingsErrorProps {
  error: unknown;
  retry: () => void;
}

/** 설정 화면을 불러오지 못했을 때 (읽기 실패, docs/design.md 1.9, 5.4) */
export default function SettingsError({ error, retry }: SettingsErrorProps) {
  return <LoadError error={error} retry={retry} />;
}
