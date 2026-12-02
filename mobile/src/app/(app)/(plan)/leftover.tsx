import { useLocalSearchParams } from "expo-router";
import { LeftoverSheet } from "../../../plan/leftover-sheet";

/** 남은 끼니 고르기 시트 (design-v3 38.4). 주소 값: 처음 끼니 칸의 날짜와 끼니. */
export default function LeftoverRoute() {
  const { date, slot } = useLocalSearchParams<{ date: string; slot: string }>();
  return <LeftoverSheet date={date} slot={slot} />;
}
