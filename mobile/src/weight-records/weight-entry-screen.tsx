import { Stack, useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import type { WeightRecordView } from "../../../domain/body-profile.ts";
import {
  useServerToday,
  useWeightRecords,
} from "../body-profile/body-profile-requests";
import { size } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { ReadableScroll } from "../ui/readable-scroll";
import { WeightEntryForm } from "./weight-entry-form";
import { ADD_TITLE, EDIT_TITLE } from "./weight-record-messages";
import type { WeightEntryVia } from "./weight-record-paths";

/**
 * 몸무게 넣기·고치기 화면 (docs/design-v3/19-weight-records.md 49.3). 주소의 `date`가 있으면 그날 줄을 고친다.
 * - 몸 정보 화면·목록이 이미 읽은 목록으로 바로 그린다. 처음 읽는 동안만 칸 자리 뼈대, 실패하면 v2 1.11 오류 화면
 * - 고칠 줄이 목록에 없으면(그사이 다른 곳에서 지움) 오류 화면과 **다시 시도**
 * - 처음 찾은 줄을 붙잡아 둔다: 지운 뒤 목록을 다시 읽어 줄이 빠져도, 떠나기 전까지 칸이 오류 화면으로 바뀌지 않게
 */
export function WeightEntryScreen() {
  const { date, via } = useLocalSearchParams<{
    date?: string;
    via?: WeightEntryVia;
  }>();
  const records = useWeightRecords();
  const today = useServerToday();
  const editing = date !== undefined;
  const opened = useRef<WeightRecordView | null>(null);
  const title = editing ? EDIT_TITLE : ADD_TITLE;

  if (records.data === undefined || today === null) {
    return (
      <ReadableScroll testID="weight-entry-screen">
        <Stack.Screen options={{ title }} />
        {records.isError ? (
          <LoadError
            onRetry={() => void records.refetch()}
            retrying={records.isFetching}
          />
        ) : (
          <FormGroup skeletonHeight={size.row * 3} />
        )}
      </ReadableScroll>
    );
  }

  if (editing && opened.current === null) {
    opened.current = records.data.find((row) => row.date === date) ?? null;
  }
  const record = opened.current;
  if (editing && record === null) {
    return (
      <ReadableScroll testID="weight-entry-screen">
        <Stack.Screen options={{ title }} />
        <LoadError
          onRetry={() => void records.refetch()}
          retrying={records.isFetching}
        />
      </ReadableScroll>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <WeightEntryForm
        record={record}
        records={records.data}
        today={today}
        via={via}
      />
    </>
  );
}
