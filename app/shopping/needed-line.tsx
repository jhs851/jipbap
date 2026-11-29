interface NeededLineProps {
  /** `3.5모`, `12개` */
  needed: string;
  /** `4모`, `15구 1판` */
  purchase: string;
}

/**
 * 필요량 줄 (docs/design.md 3.3): `필요 3.5모 → 4모 구매`.
 * 스크린리더는 `→`를 읽지 않고 쉼표로 읽는다: "필요 3.5모, 4모 구매".
 */
export function NeededLine({ needed, purchase }: NeededLineProps) {
  return (
    <p className="mt-1 text-caption text-ink-muted tabular-nums">
      필요 {needed}
      <span aria-hidden="true"> → </span>
      <span className="sr-only">, </span>
      {purchase} 구매
    </p>
  );
}
