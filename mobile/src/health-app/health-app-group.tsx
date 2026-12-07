import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { formatHistoryMoment } from "../talk-history/history-time";
import { space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { NoticeLine } from "../ui/notice-line";
import { TextButtonRow } from "../ui/text-button-row";
import { ValueRow } from "../ui/value-row";
import { addWeightHref } from "../weight-records/weight-record-paths";
import {
  ADD_WEIGHT_MYSELF,
  EMPTY_NOTE,
  HEALTH_FOOTER,
  HEALTH_HEADER,
  HEALTH_ROW_LABEL,
  IMPORT_FROM_HEALTH,
  IMPORT_FROM_HEALTH_HINT,
  IMPORT_NOW,
  importedAt,
  NO_IMPORTED_RECORD,
  OPEN_PHONE_SETTINGS,
  OPEN_PHONE_SETTINGS_HINT,
} from "./health-app-messages";
import { useHealthApp } from "./health-app-store";
import { HealthImportingRow } from "./health-importing-row";
import { healthAvailable } from "./health-kit";
import { HealthNoteRow } from "./health-note-row";
import { useHealthImport } from "./use-health-import";

type Shape = "notLinked" | "importing" | "imported" | "empty";

/**
 * 몸 정보 화면 4번 건강 앱 묶음 (design-v3 51.2·51.3). 지금 몸무게 다음, 몸무게 기록 앞.
 * - 건강 앱이 없는 기기에서는 머리말·묶음·꼬리말·알림 줄 자리 모두 없다 (F3-32 2번)
 * - 상태는 기기 값으로 바로 그린다 (로딩 뼈대 없음). 상태는 값 글자로 가른다 (색 아님)
 * - 결과 알림 줄은 묶음 아래 8, 꼬리말 다음 (51.3)
 */
export function HealthAppGroup() {
  const { state, importing } = useHealthApp();
  const { notices, link, importAgain, openSettings } = useHealthImport();
  if (!healthAvailable()) return null;

  const settled: Exclude<Shape, "importing"> = !state.linked
    ? "notLinked"
    : state.lastNewAt !== null
      ? "imported"
      : "empty";
  const shape: Shape = importing ? "importing" : settled;

  return (
    <>
      <FormGroup
        header={HEALTH_HEADER}
        // 가져오는 중의 꼬리말은 그 상태 전의 것 그대로 (51.3)
        footer={HEALTH_FOOTER[settled]}
        testID={`health-group-${shape}`}
      >
        {shape === "importing" && <HealthImportingRow />}
        {shape === "notLinked" && (
          <TextButtonRow
            label={IMPORT_FROM_HEALTH}
            accessibilityHint={IMPORT_FROM_HEALTH_HINT}
            onPress={link}
            testID="health-link"
          />
        )}
        {shape === "imported" && (
          <ValueRow
            label={HEALTH_ROW_LABEL}
            value={importedAt(
              formatHistoryMoment(state.lastNewAt as string, new Date()),
            )}
            testID="health-imported-at"
          />
        )}
        {shape === "imported" && (
          <TextButtonRow
            label={IMPORT_NOW}
            onPress={importAgain}
            testID="health-import-now"
          />
        )}
        {shape === "empty" && (
          <ValueRow
            label={HEALTH_ROW_LABEL}
            value={NO_IMPORTED_RECORD}
            testID="health-no-record"
          />
        )}
        {shape === "empty" && (
          <HealthNoteRow text={EMPTY_NOTE} testID="health-empty-note" />
        )}
        {shape === "empty" && (
          <TextButtonRow
            label={OPEN_PHONE_SETTINGS}
            accessibilityHint={OPEN_PHONE_SETTINGS_HINT}
            onPress={openSettings}
            testID="health-open-settings"
          />
        )}
        {shape === "empty" && (
          <TextButtonRow
            label={ADD_WEIGHT_MYSELF}
            onPress={() => router.push(addWeightHref())}
            testID="health-add-weight"
          />
        )}
      </FormGroup>
      {notices.map((notice) => (
        <View key={notice.text} style={styles.notice} testID="health-notice">
          <NoticeLine kind={notice.kind} text={notice.text} />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  // 묶음 → 8 → 알림 줄, 좌우 16 (51.3, 지금 몸무게 알림 줄과 같은 자리)
  notice: { marginTop: space.xs, paddingHorizontal: space.md },
});
