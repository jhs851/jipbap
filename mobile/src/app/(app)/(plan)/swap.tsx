import { useLocalSearchParams } from "expo-router";
import { SwapSheet } from "../../../plan/swap-sheet";

/** 교체 시트 (docs/design-v2.md 2.8). 주소 값: 칸의 날짜와 끼니. */
export default function SwapRoute() {
  const { date, slot } = useLocalSearchParams<{ date: string; slot: string }>();
  return <SwapSheet date={date} slot={slot} />;
}
