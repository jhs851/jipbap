/**
 * 진동 일괄 확인 (F2-13, docs/design-v2.md 1.10 "동작별 목록"·"진동 없음").
 * 앱 코드에서 진동을 내는 자리(`haptic.success|warning|error|light`)를 모두 찾아 명세의 표와 대조한다.
 * - 진동을 내는 파일마다 낼 수 있는 종류가 표와 같아야 한다 (빠진 종류, 표에 없는 종류 모두 실패).
 * - 표에 없는 파일이 진동을 내기 시작하면 실패한다 (새 동작은 1.10에 있는지 보고 이 표에 더한다).
 * - "진동 없음" 동작을 맡은 파일은 진동을 내지 않는다.
 * 언제 내는지(결과가 보이는 순간, 한 번)는 화면 테스트들이 Haptics 호출로 확인한다 (plan-actions, swap-edge, settings-screen 등).
 * 실기기 느낌은 mobile/README.md "진동 확인 순서"로 심바가 본다.
 */
// 앱 tsconfig에는 Node 타입이 없어 이 테스트가 쓰는 만큼만 적는다 (Jest는 Node에서 돈다)
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require("node:fs") as {
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: "utf8") => string;
  statSync: (path: string) => { isDirectory: () => boolean };
};
const { join, relative } = require("node:path") as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

type Kind = "success" | "warning" | "error" | "light";

/** 파일 → 1.10 표에서 그 파일이 맡은 동작들의 진동 종류 */
const EXPECTED: Record<string, { kinds: Kind[]; actions: string }> = {
  "plan/use-week-actions.ts": {
    kinds: ["error", "success", "warning"],
    actions:
      "확정 success, 새로 짜기 success / 기준 못 맞춘 날 warning, 실패·거절 error",
  },
  "plan/swap-sheet.tsx": {
    kinds: ["error", "light", "warning"],
    actions: "교체 light / 간식도 바뀜 warning, 실패·거절 error",
  },
  "plan/use-meal-out-actions.ts": {
    kinds: ["error", "light", "warning"],
    actions:
      "외식·스킵 표시 light, 해제 light / 기준 벗어남·간식 바뀜 warning, 실패·거절 error",
  },
  "plan/use-place-leftover.ts": {
    kinds: ["error", "light", "warning"],
    actions:
      "남은 끼니 넣기·옮기기 light / 기준 벗어남·다른 칸이 바뀜 warning, 실패·거절 error (design-v3 38.5, 1.10)",
  },
  "plan/use-meal-rating-actions.ts": {
    kinds: ["error", "light"],
    actions:
      "평가 저장·바꾸기·지우기 light (알림 버튼 나 방식 포함), 실패·거절 error",
  },
  "kakao-share/use-share-action.ts": {
    kinds: ["error"],
    actions:
      "지금 끼니 카카오톡 공유: 열림은 진동 없음(보냄·취소를 모름), 인터넷 없음·SDK 실패 error (design-v3 62.7, 1.10)",
  },
  "shopping/use-shopping-checks.ts": {
    kinds: ["error", "light"],
    actions:
      "집에 있음 체크·해제 누르는 순간 light, 저장 실패로 되돌아감 error",
  },
  "recipes/recipe-form-screen.tsx": {
    kinds: ["error", "success"],
    actions:
      "레시피 저장 success, 비활성화·다시 활성화 success, 삭제 success (design-v3 36.3), 실패·거절 error",
  },
  "recipes/use-trash-actions.ts": {
    kinds: ["error", "light"],
    actions:
      "휴지통 되살리기·완전히 삭제 light, 실패·거절 error (design-v3 36.6)",
  },
  "recipes/use-nutrition-calc.ts": {
    kinds: ["error"],
    actions: "재료로 계산 실패·거절 error (성공은 진동 없음)",
  },
  "settings/settings-form.tsx": {
    kinds: ["error", "success"],
    actions: "설정 저장 success (결과마다 한 번), 입력 거절·실패 error",
  },
  "settings/use-new-staple-rows.tsx": {
    kinds: ["error", "light"],
    actions: "새 재료 만들기 light, 실패·거절 error (design-v3 40.1)",
  },
  "settings/staple-group.tsx": {
    kinds: ["error", "light"],
    actions: "상시 재고 추가·해제 light, 실패·거절 error",
  },
  "admin/admin-screen.tsx": {
    kinds: ["error", "light", "success"],
    actions:
      "승인·거절 success, AI 스위치 바꿈 light, 실패 error (design-v3 32.3·32.4)",
  },
  "admin/temporary-password-sheet.tsx": {
    kinds: ["success"],
    actions: "임시 비밀번호 복사 success (32.4)",
  },
  "auth/onboarding-screen.tsx": {
    kinds: ["error", "success"],
    actions: "온보딩 저장 success, 입력 거절·실패 error (design-v3 34.3)",
  },
  "ai/log-consent-group.tsx": {
    kinds: ["error", "success"],
    actions:
      "말로 시키기 기록 끄고 지우기 success, 켜기·끄기 실패 error. 켜기 성공은 진동 없음 (v2 14.5)",
  },
  "ai/ai-group.tsx": {
    kinds: ["error", "success"],
    actions: "AI 동의 거두기 success, 실패 error (v2 14.5)",
  },
  "talk-history/use-history-delete.ts": {
    kinds: ["error", "success"],
    actions:
      "대화 기록 한 대화 지우기·모두 지우기 success, 실패 error (design-v3 46.6)",
  },
  "coupang-webview/auto-cart-consent-sheet.tsx": {
    kinds: ["error"],
    actions:
      "쿠팡 위험 안내 동의 실패 error, 동의 성공은 진동 없음 (design-v3 54.3)",
  },
  "coupang-webview/cart-result-step.tsx": {
    kinds: ["success", "warning"],
    actions:
      "앱 웹뷰 담기 결과: 모두 담음 success, 실패·멈춘 이유 있음 warning, 멈추기로만 멈춤은 진동 없음 (design-v3 54.8)",
  },
  "coupang-webview/cart-before-failure.tsx": {
    kinds: ["error"],
    actions: "앱 웹뷰 담기 전 실패 error (54.9)",
  },
  "coupang-webview/use-coupang-save.ts": {
    kinds: ["error", "success"],
    actions:
      "앱 웹뷰 상품 저장·바꾸기·고치기·지우기 success, 1개의 양 오류·저장·지우기 실패·웹뷰가 열리지 않음 error (design-v3 55.5~55.7)",
  },
  "shopping/use-all-cart.ts": {
    kinds: ["error"],
    actions: "모두 담기를 누른 뒤 장보기 다시 읽기 실패 error (54.2)",
  },
  "photo-fill/use-photo-fill.ts": {
    kinds: ["error"],
    actions:
      "사진으로 채우기 읽지 못함·실패 error (design-v3 60.5). 채움·그만두기·카메라 권한 거부는 진동 없음 (60.3·60.4·60.8)",
  },
  "ai/ai-consent-sheet.tsx": {
    kinds: ["error", "success"],
    actions:
      "AI 동의 success, 동의 실패·기록 동의만 실패 error (design-v3 33.3)",
  },
  "ai/consent-sheet-frame.tsx": {
    kinds: ["error"],
    actions:
      "동의 시트 셋(AI·①·②)의 처리방침 열기 실패 error (design-v3 33.3, 47.1)",
  },
  "body-profile/body-consent-sheet.tsx": {
    kinds: ["error", "success"],
    actions:
      "① 몸 정보 저장 동의·② 몸 정보 AI 전송 동의 success, 동의 실패·② ai_consent_required error (design-v3 47.2·47.4, v2 1.10)",
  },
  "assistant/body-ai-consent-content.tsx": {
    kinds: ["error", "success"],
    actions:
      "말하기 안 ② 몸 정보 AI 전송 동의 success, 동의 실패·거절 error (design-v3 50.2, 47.4)",
  },
  "health-app/use-health-import.ts": {
    kinds: ["error", "success"],
    actions:
      "건강 앱에서 새 줄을 가져옴 success, 읽기·보내기 실패 error. 새 기록 없음·값 없음·저절로 읽기는 진동 없음 (design-v3 51.4)",
  },
  "body-profile/use-body-consent-withdraw.ts": {
    kinds: ["error", "success"],
    actions: "①·② 동의 거두기 success, 실패 error (design-v3 47.4)",
  },
  "body-profile/body-input-form.tsx": {
    kinds: ["error"],
    actions:
      "몸 정보 저장 거절(칸 문구)·실패 error, 저장 성공은 진동 없음 (design-v3 48.3)",
  },
  "body-profile/body-recommendation-screen.tsx": {
    kinds: ["error", "success"],
    actions:
      "추천 기준 저장 success, 추천이 바뀜·저장 불가·거절·실패 error, 저장하지 않음은 진동 없음 (design-v3 48.4, v2 1.10)",
  },
  "weight-records/weight-entry-form.tsx": {
    kinds: ["error", "success"],
    actions:
      "몸무게 저장 success, 저장 거절(칸 문구)·실패·① 없이 돌아옴 error (design-v3 49.3·49.6, v2 1.10)",
  },
  "weight-records/use-delete-weight-record.ts": {
    kinds: ["error", "success"],
    actions: "몸무게 기록 지우기 success, 실패 error (design-v3 49.3·49.6)",
  },
  "assistant/use-assistant-session.ts": {
    kinds: ["error", "success", "warning"],
    actions:
      "말로 시키기 적용 success / 간식 바뀜·기준 못 맞춘 날 warning, AI 실패·적용 거절·실패 error (16.8)",
  },
  "plan/use-forget-remembered.ts": {
    kinds: ["error", "light"],
    actions: "기억해 둔 일정 지우기 light, 실패·거절 error (17.3)",
  },
  // v3 로그인 묶음 (design-v3 31장, 34.2): 실패 error, 성공·복사 success, 31.7 로그인 끝남 안내 warning
  "auth/auth-provider.tsx": {
    kinds: ["warning"],
    actions: "로그인이 끝나 로그인 첫 화면 + 안내 warning (31.7)",
  },
  "auth/login-screen.tsx": {
    kinds: ["error"],
    actions: "처리방침을 열지 못함 error (31.9)",
  },
  "auth/social-sign-in-buttons.tsx": {
    kinds: ["error"],
    actions: "Apple·Google 로그인 실패 error (31.3)",
  },
  "auth/email-sign-in-screen.tsx": {
    kinds: ["error", "success"],
    actions: "로그인 실패 error, 문의 이메일 주소 복사 success (31.4)",
  },
  "auth/application-screen.tsx": {
    kinds: ["error", "success"],
    actions: "신청 성공 success, 칸 오류·실패 error (31.5)",
  },
  "auth/pending-screen.tsx": {
    kinds: ["error"],
    actions: "상태를 확인하지 못함 error (31.6. 승인되면 화면이 바뀜)",
  },
  "auth/new-password-screen.tsx": {
    kinds: ["error", "success"],
    actions: "비밀번호 바꾸기 success, 칸 오류·실패 error (31.8)",
  },
  "auth/use-account-deletion.ts": {
    kinds: ["error", "success"],
    actions: "계정 지우기(신청 취소) success, 실패 error (31.10)",
  },
  "settings/account-screen.tsx": {
    kinds: ["error", "success"],
    actions: "문의 이메일 주소 복사 success, 처리방침을 열지 못함 error (34.2)",
  },
  "ingredients/perform-ingredient-change.ts": {
    kinds: ["error", "success"],
    actions:
      "재료 지우기·단위 바꾸기 success, 실패·거절(not_found 제외) error (design-v3 58.8)",
  },
  "settings/use-rating-reminders.ts": {
    kinds: ["error"],
    actions:
      "평가 요청 켜고 끄기·시각 저장 실패 error (성공은 시스템 스위치가 내는 것만, 11.5)",
  },
};

/**
 * 1.10 표에 있지만 아직 만들고 있는 파일 (다른 티켓). 만들어지면 위 표로 옮긴다.
 * 말로 시키기 적용(16.8)은 성공 success / 간식·기준 경고 warning / 실패 error여야 한다.
 */
const IN_PROGRESS: Record<string, Kind[]> = {};

/** "진동 없음" 동작(1.10)을 맡은 파일: 이동, 보기, 쿠팡 열기, 알림·위젯으로 들어옴, 권한 묻기, 아이폰 설정 열기 */
const SILENT = [
  "plan/week-nav-row.tsx",
  "plan/week-status-line.tsx",
  "plan/day-row.tsx",
  "plan/draft-review.tsx",
  "plan/meal-menu.tsx",
  "shopping/coupang-button.tsx",
  "shopping/use-opened-coupang.ts",
  "navigation/plan-day-request.ts",
  "viewed-week/viewed-week-provider.tsx",
  "notifications/notification-boot.tsx",
  "notifications/offer-notification-permission.ts",
  "notifications/enable-notifications.ts",
  "settings/notification-group.tsx",
  "widget/today-widget-sync.tsx",
  "ui/load-error.tsx",
  // 미리 보기 읽기와 그 실패, "지울 수 없음" 경고창, 확인 화면 열기 (design-v3 58.8 진동 없음)
  "ingredients/use-ingredient-actions.ts",
];

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "testing" ? [] : sourceFiles(path);
    }
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function hapticKinds(path: string): Kind[] {
  const found = readFileSync(path, "utf8").matchAll(
    /\bhaptic\.(success|warning|error|light)\b/g,
  );
  return [...new Set([...found].map((match) => match[1] as Kind))].sort();
}

const used = new Map(
  sourceFiles(SRC)
    .filter((path) => !path.endsWith(join("theme", "tokens.ts")))
    .map((path) => [relative(SRC, path), hapticKinds(path)] as const)
    .filter(([, kinds]) => kinds.length > 0),
);

describe("F2-13 진동 일괄 확인 (1.10 표와 코드의 진동 자리 대조)", () => {
  it.each(Object.entries(EXPECTED))(
    "%s: 표의 종류와 같다",
    (file, { kinds }) => {
      expect(used.get(file) ?? []).toEqual([...kinds].sort());
    },
  );

  it("표에 없는 파일은 진동을 내지 않는다 (새 진동은 1.10을 보고 표에 더한다)", () => {
    const unknown = [...used.keys()].filter(
      (file) => !(file in EXPECTED) && !(file in IN_PROGRESS),
    );
    expect(unknown).toEqual([]);
  });

  it.each(SILENT)("%s: 진동 없음 동작이라 진동을 내지 않는다", (file) => {
    expect(used.get(file) ?? []).toEqual([]);
  });

  it("만들고 있는 파일은 표의 종류 밖을 쓰지 않는다", () => {
    for (const [file, kinds] of Object.entries(IN_PROGRESS)) {
      for (const kind of used.get(file) ?? []) expect(kinds).toContain(kind);
    }
  });
});
