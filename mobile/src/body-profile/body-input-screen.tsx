import { Stack } from "expo-router";
import { useState } from "react";
import { size } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { ReadableScroll } from "../ui/readable-scroll";
import { BodyInputForm } from "./body-input-form";
import { ADD_PROFILE, EDIT_PROFILE } from "./body-profile-messages";
import type { BodyPlace } from "./body-profile-paths";
import {
  useBodyProfile,
  useServerToday,
  useWeightRecords,
} from "./body-profile-requests";

type BodyInputScreenProps = {
  place: BodyPlace;
};

/**
 * 몸 정보 입력 화면 (docs/design-v3/18-body-profile.md 48.3). 설정(몸 정보 화면 위)과 온보딩 위에서 밀어 들어간다.
 * - 고칠 때는 몸 정보 화면이 이미 읽은 값으로 바로 그린다. 처음 읽는 동안만 칸 자리 뼈대, 실패하면 v2 1.11 오류 화면
 * - 몸무게 기록(오늘 직접 기록의 골격근량)은 기다리지 않는다: 아직 없으면 골격근량 칸이 비고, 비운 채 저장해도 서버가 그날 값을 그대로 둔다
 */
export function BodyInputScreen({ place }: BodyInputScreenProps) {
  const read = useBodyProfile();
  const records = useWeightRecords();
  const today = useServerToday();
  // 저장에 성공하면 몸 정보를 다시 읽기 전에도 제목이 **몸 정보 고치기** (추천 화면의 뒤로 단추가 그 글자, 48.4)
  const [saved, setSaved] = useState(false);

  if (read.data === undefined || today === null) {
    return (
      <ReadableScroll testID="body-input-screen">
        <Stack.Screen options={{ title: ADD_PROFILE }} />
        {read.isError ? (
          <LoadError
            onRetry={() => void read.refetch()}
            retrying={read.isFetching}
          />
        ) : (
          <>
            <FormGroup skeletonHeight={size.row * 3} />
            <FormGroup skeletonHeight={size.row} />
            <FormGroup skeletonHeight={size.row * 2} />
          </>
        )}
      </ReadableScroll>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title:
            read.data.profile === null && !saved ? ADD_PROFILE : EDIT_PROFILE,
        }}
      />
      <BodyInputForm
        place={place}
        read={read.data}
        records={records.data ?? []}
        today={today}
        onSaved={() => setSaved(true)}
      />
    </>
  );
}
