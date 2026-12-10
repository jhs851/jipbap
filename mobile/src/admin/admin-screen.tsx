import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, StyleSheet, View } from "react-native";
import type { ApprovedUser } from "../../../domain/api-responses.ts";
import { useAuth } from "../auth/auth-context";
import { OFFLINE } from "../auth/auth-messages";
import { REFRESH_FAILED } from "../plan/plan-messages";
import { haptic, space } from "../theme/tokens";
import { FormGroup } from "../ui/form-group";
import { LoadError } from "../ui/load-error";
import { type NoticeKind, NoticeLine } from "../ui/notice-line";
import { ReadableScroll } from "../ui/readable-scroll";
import { formatKstDateTime } from "./admin-format";
import {
  AI_SWITCH_FAILED,
  APPLICANT_GONE,
  AUTO_CART_SWITCH_FAILED,
  aiOnAlert,
  approveAlert,
  autoCartOnAlert,
  DECISION,
  NO_PASSWORD_LOGIN,
  NOT_ADMIN,
  OFFLINE_CHANGE,
  rejectAlert,
  TEMPORARY_PASSWORD_FAILED,
  temporaryPasswordAlert,
  temporaryPasswordDone,
  USER_GONE,
} from "./admin-messages";
import {
  decideApplicant,
  issueTemporaryPassword,
  setUserFeature,
} from "./admin-requests";
import { ApplicantGroup } from "./applicant-group";
import {
  onIssuedPasswordClosed,
  rememberIssuedPassword,
} from "./temporary-password-store";
import { useAdminLists } from "./use-admin-lists";
import { UserGroup } from "./user-group";

type Notice = { kind: NoticeKind; text: string };
/** 한 번에 하나 (32.3): 지금 처리 중인 일 */
type Busy =
  | { kind: "decide"; userId: string; decision: "approve" | "reject" }
  | { kind: "ai"; userId: string; next: boolean }
  | { kind: "autoCart"; userId: string; next: boolean }
  | { kind: "password"; userId: string }
  | null;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 사용자 관리 (docs/design-v3/02-admin.md 32장, F3-06·F3-07). 심바 계정만 들어온다 (설정의 계정 묶음).
 * 신청 목록과 사용자 목록을 함께 읽고, 당겨서·다시 나타나면 함께 다시 읽는다.
 * 승인·거절·AI 스위치·임시 비밀번호는 한 번에 하나다. 결과는 그 묶음 아래 알림 줄.
 */
export function AdminScreen() {
  const queryClient = useQueryClient();
  const { applicants, users } = useAdminLists();
  const { refreshMe } = useAuth();
  const [busy, setBusy] = useState<Busy>(null);
  const [applicantNotice, setApplicantNotice] = useState<Notice | null>(null);
  const [userNotices, setUserNotices] = useState<Record<string, Notice>>({});
  const [pulling, setPulling] = useState(false);
  const firstFocus = useRef(true);
  const lists = useRef({ applicants, users, refreshMe });
  lists.current = { applicants, users, refreshMe };

  function reloadAll() {
    void lists.current.applicants.refetch();
    void lists.current.users.refetch();
    // 설정 칸의 대기 수 (32.1)
    void lists.current.refreshMe();
  }

  useFocusEffect(
    // biome-ignore lint/correctness/useExhaustiveDependencies: reloadAll은 ref로 지금 목록을 읽는다
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reloadAll();
    }, []),
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadAll은 ref로 지금 목록을 읽는다
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") reloadAll();
    });
    return () => subscription.remove();
  }, []);

  // 임시 비밀번호 시트를 닫으면 그 사용자 묶음 아래 완료 문구 (32.4 3번)
  useEffect(
    () =>
      onIssuedPasswordClosed((closed) =>
        setUserNotices((current) => ({
          ...current,
          [closed.userId]: {
            kind: "done",
            text: temporaryPasswordDone(closed.until),
          },
        })),
      ),
    [],
  );

  function setUserNotice(userId: string, notice: Notice) {
    setUserNotices((current) => ({ ...current, [userId]: notice }));
  }

  function leaveNotAdmin() {
    haptic.error();
    Alert.alert(NOT_ADMIN);
    router.back();
  }

  async function decide(
    userId: string,
    name: string,
    decision: "approve" | "reject",
  ) {
    setBusy({ kind: "decide", userId, decision });
    setApplicantNotice(null);
    const result = await decideApplicant(userId, decision);
    setBusy(null);
    if (result.kind === "success") {
      haptic.success();
      setApplicantNotice({ kind: "done", text: DECISION[decision].done(name) });
      reloadAll();
      return;
    }
    if (result.kind === "rejected" && result.body.reason === "not_admin") {
      leaveNotAdmin();
      return;
    }
    haptic.error();
    if (result.kind === "rejected") {
      setApplicantNotice({ kind: "failure", text: APPLICANT_GONE });
      reloadAll();
      return;
    }
    setApplicantNotice({
      kind: "failure",
      text: result.network === true ? OFFLINE : DECISION[decision].failed,
    });
    // 서버에서는 됐을 수 있다 (v2 1.17): 조용히 다시 읽는다
    if (result.network !== true) reloadAll();
  }

  function confirmDecide(
    userId: string,
    name: string,
    decision: "approve" | "reject",
  ) {
    const alert =
      decision === "approve" ? approveAlert(name) : rejectAlert(name);
    Alert.alert(alert.title, alert.body, [
      { text: "취소", style: "cancel" },
      {
        text: alert.ok,
        style: decision === "reject" ? "destructive" : "default",
        onPress: () => void decide(userId, name, decision),
      },
    ]);
  }

  /** AI·쿠팡 자동 담기 스위치 (32.4: 보내는 동안·성공·실패가 같다. 실패 문구만 다르다) */
  async function changeFeature(
    user: ApprovedUser,
    feature: "ai" | "autoCart",
    next: boolean,
  ) {
    setBusy({ kind: feature, userId: user.userId, next });
    setUserNotices(({ [user.userId]: _gone, ...rest }) => rest);
    const result = await setUserFeature(
      user.userId,
      feature === "ai" ? { aiEnabled: next } : { autoCartEnabled: next },
    );
    if (result.kind === "success") {
      haptic.light();
      // 보낸 값이 목록에 보이도록 다시 읽은 뒤 처리 중을 푼다 (스위치가 옛 값으로 튀지 않게)
      await queryClient.invalidateQueries({
        queryKey: ["admin", "users"],
      });
      setBusy(null);
      return;
    }
    setBusy(null);
    if (result.kind === "rejected" && result.body.reason === "not_admin") {
      leaveNotAdmin();
      return;
    }
    haptic.error();
    if (result.kind === "rejected") {
      setUserNotice(user.userId, { kind: "failure", text: USER_GONE });
      reloadAll();
      return;
    }
    setUserNotice(user.userId, {
      kind: "failure",
      text:
        result.network === true
          ? OFFLINE_CHANGE
          : (feature === "ai" ? AI_SWITCH_FAILED : AUTO_CART_SWITCH_FAILED)[
              next ? "on" : "off"
            ],
    });
    if (result.network !== true) reloadAll();
  }

  /** 켤 때만 경고창, 끌 때는 바로 보낸다 (32.4 AI·쿠팡 자동 담기 같음. 자동 담기 끌 때 PC 안내는 보류 379행) */
  function toggleFeature(
    user: ApprovedUser,
    feature: "ai" | "autoCart",
    next: boolean,
  ) {
    if (!next) {
      void changeFeature(user, feature, false);
      return;
    }
    const alert =
      feature === "ai"
        ? aiOnAlert(user.name)
        : autoCartOnAlert(user.name, user.isSelf);
    Alert.alert(alert.title, alert.body, [
      { text: "취소", style: "cancel" },
      {
        text: alert.ok,
        onPress: () => void changeFeature(user, feature, true),
      },
    ]);
  }

  async function makePassword(user: ApprovedUser) {
    setBusy({ kind: "password", userId: user.userId });
    setUserNotices(({ [user.userId]: _gone, ...rest }) => rest);
    const result = await issueTemporaryPassword(user.userId);
    setBusy(null);
    if (result.kind === "success") {
      rememberIssuedPassword({
        userId: user.userId,
        name: user.name,
        password: result.body.temporaryPassword,
        until: formatKstDateTime(new Date(Date.now() + DAY_MS).toISOString()),
      });
      router.push("/settings/temporary-password");
      return;
    }
    if (result.kind === "rejected" && result.body.reason === "not_admin") {
      leaveNotAdmin();
      return;
    }
    haptic.error();
    if (result.kind === "rejected" && result.body.reason === "not_found") {
      setUserNotice(user.userId, { kind: "failure", text: USER_GONE });
      reloadAll();
      return;
    }
    setUserNotice(user.userId, {
      kind: "failure",
      text:
        result.kind === "rejected"
          ? NO_PASSWORD_LOGIN
          : result.network === true
            ? OFFLINE_CHANGE
            : TEMPORARY_PASSWORD_FAILED,
    });
  }

  function confirmPassword(user: ApprovedUser) {
    const alert = temporaryPasswordAlert(user.name);
    Alert.alert(alert.title, alert.body, [
      { text: "취소", style: "cancel" },
      {
        text: alert.ok,
        style: "destructive",
        onPress: () => void makePassword(user),
      },
    ]);
  }

  async function pull() {
    setPulling(true);
    await Promise.all([applicants.refetch(), users.refetch(), refreshMe()]);
    setPulling(false);
  }

  if (applicants.data === undefined || users.data === undefined) {
    const failed =
      (applicants.isError && applicants.data === undefined) ||
      (users.isError && users.data === undefined);
    return (
      <ReadableScroll testID="admin-screen">
        {failed ? (
          <LoadError
            onRetry={reloadAll}
            retrying={applicants.isFetching || users.isFetching}
          />
        ) : (
          <View testID="admin-skeleton">
            <FormGroup header="신청" skeletonHeight={120} />
            <FormGroup header="사용자" skeletonHeight={144} />
          </View>
        )}
      </ReadableScroll>
    );
  }

  const ordered = [
    ...users.data.filter((user) => user.isSelf),
    ...users.data.filter((user) => !user.isSelf),
  ];
  const refreshFailed = applicants.isError || users.isError;

  return (
    <ReadableScroll testID="admin-screen" onRefresh={pull} refreshing={pulling}>
      {refreshFailed && (
        <View style={styles.notice}>
          <NoticeLine
            kind="failure"
            text={REFRESH_FAILED}
            action={{ label: "다시 시도", onPress: reloadAll }}
          />
        </View>
      )}
      <ApplicantGroup
        applicants={applicants.data}
        busy={busy?.kind === "decide" ? busy : null}
        locked={busy !== null}
        notice={applicantNotice}
        onDecide={confirmDecide}
      />
      {ordered.map((user, index) => (
        <UserGroup
          key={user.userId}
          header={index === 0 ? `사용자 ${users.data.length}` : undefined}
          user={user}
          last={index === ordered.length - 1}
          pendingAi={
            busy?.kind === "ai" && busy.userId === user.userId
              ? busy.next
              : null
          }
          pendingAutoCart={
            busy?.kind === "autoCart" && busy.userId === user.userId
              ? busy.next
              : null
          }
          makingPassword={
            busy?.kind === "password" && busy.userId === user.userId
          }
          locked={busy !== null}
          notice={userNotices[user.userId] ?? null}
          onToggleAi={(next) => toggleFeature(user, "ai", next)}
          onToggleAutoCart={(next) => toggleFeature(user, "autoCart", next)}
          onMakePassword={() => confirmPassword(user)}
        />
      ))}
    </ReadableScroll>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.md, paddingTop: space.xs },
});
